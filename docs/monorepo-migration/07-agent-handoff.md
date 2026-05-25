# 07 — Agent Handoff Prompt

> **COPY AND PASTE the block below into your next agent.**  
> It contains everything needed to continue implementation without repeating planning work.

---

```
# CONTEXT
You are continuing a monorepo migration that has been fully planned. You MUST read and follow the existing plans in docs/monorepo-migration/ before making any changes.

# CRITICAL DECISION: Frontend Repo is the Monorepo Host
We are using the FRONTEND repo as the monorepo host.
- Monorepo path on disk: /Users/aliraza/.supacode/repos/mackinac-frontend/chore-trunk-based
- Monorepo remote: https://github.com/Pipeline-consulting/mackinac-frontend
- Current branch: chore-trunk-based
- Target merge branch: main

# EXTERNAL BACKEND REPO (to import Railway code from)
- Remote: https://github.com/Pipeline-consulting/mackinac-backend
- Contains: Railway REST API + original Supabase code
- To be archived after migration

# WHY THIS MATTERS
The frontend repo already has:
- FE code moved to apps/web/
- Supabase squash-imported into services/mackinac-backend/ (but is MISSING deno.json and tests)
- GitHub Actions workflows scaffolded (pr-check, deploy-staging, deploy-production)
- Netlify secrets may or may not be present
- NO staging Supabase project
- NO Railway deploy via GitHub Actions yet
- NO path-aware PR checks yet

# TARGET MONORepo STRUCTURE (in this repo)
/
  apps/web/                          ← FE code (already here)
  services/mackinac-backend/         ← Supabase (already here, needs tooling)
    supabase/functions/
    supabase/migrations/
    supabase/config.toml
    deno.json                        ← MISSING — must be added
  services/mackinac-api/             ← Railway REST API (MUST be imported)
    package.json
    src/
    ...
  packages/                          ← empty placeholder
  .github/workflows/
    pr-check.yml                     ← needs path-aware rewrite
    deploy-staging.yml              ← needs Railway + backend test gate
    deploy-production.yml           ← needs Railway + manual approval
  package.json                       ← root npm workspaces config

# DEPLOYMENT MODEL (LOCKED — DO NOT CHANGE)
- Single branch: main
- PRs merged -> main
- Push/merge to main -> STAGING deploy (FE + Supabase + Railway)
- GitHub Release published -> PRODUCTION deploy (FE + Supabase + Railway)
- Production deploy requires manual approval via GitHub environment
- After cutover: disable Netlify auto-deploy from Git

# BASELINE EVIDENCE (see docs/monorepo-migration/06-baseline-evidence.md)
- FE: already in apps/web/, build/lint assumed working
- Supabase: 34 migrations (no duplicates), ~16 edge functions, config.toml present
- Supabase MISSING: deno.json, deno.lock, import_map.json, tests
- Railway API: not yet imported (lives in external mackinac-backend repo)

# SUPABASE FUNCTION DEPLOY FLAGS
The config.toml already has inline verify_jwt overrides.
BUT the cutover plan requires ALSO adding an explicit deploy script list.
These functions must be deployed with --no-verify-jwt:
  send-welcome-email, send-password-reset, send-contact-email,
  send-invite-email, send-reminder-email, test-resend,
  send-otp, verify-otp, groq-transcribe, groq-analyze-answers,
  send-meeting-notes, get-source-structure, archive-url

# YOUR TASK
Implement the remaining phases from docs/monorepo-migration/02-phased-migration-plan.md.

## Step 1: Read the plans
Read these files:
- docs/monorepo-migration/01-decisions-and-scope.md
- docs/monorepo-migration/02-phased-migration-plan.md
- docs/monorepo-migration/08-railway-service-coordination.md

## Step 2: Add Deno tooling to Supabase service
Create/repair services/mackinac-backend/deno.json:
- Reference EverRaise: /Users/aliraza/boostpanda/services/raiser/raiser-backend/services/raiser-backend/deno.json
- Configure tasks: serve, deploy
- Configure lint rules (exclude no-explicit-any, no-unused-vars, require-await)
- Configure fmt rules (tabs=false, lineWidth=100, singleQuote=true)
- Set importMap path if needed

## Step 3: Import Railway API code
1. Clone or inspect the Railway code from the mackinac-backend external repo
2. Copy Railway API code into services/mackinac-api/
3. Preserve package.json, src/, and any other config files
4. Do NOT copy:
   - .git/
   - node_modules/
   - Any Supabase code (that stays in services/mackinac-backend/)
   - .github/workflows/ from old repo

## Step 4: Create/update root package.json
Ensure root package.json has:
{
  "name": "mackinac-monorepo",
  "private": true,
  "workspaces": ["apps/*", "services/*", "packages/*"],
  "scripts": {
    "web:dev": "npm run dev -w apps/web",
    "web:build": "npm run build -w apps/web",
    "web:lint": "npm run lint -w apps/web",
    "backend:lint": "cd services/mackinac-backend && deno lint supabase/functions/",
    "backend:functions": "cd services/mackinac-backend && supabase functions serve"
  }
}

## Step 5: Rewrite pr-check.yml with path filters
- Add dorny/paths-filter@v3
- Filters:
  - web: apps/web/**
  - backend: services/mackinac-backend/**
  - api: services/mackinac-api/**
- FE job runs only when web changes
- Backend job runs only when backend changes (deno lint + migrate conflict check)
- API job runs only when api changes (build/health check)

## Step 6: Rewrite deploy-staging.yml
- Trigger: push to main
- Environment: staging
- Jobs (serialized gates):
  1. backend-lint (deno lint on supabase/functions/)
  2. validate-backend-secrets (needs backend-lint)
  3. deploy-backend-staging (needs validate-backend-secrets)
     - supabase link, db push -p, edge function deploy with explicit --no-verify-jwt list
  4. validate-api-secrets (needs backend-lint)
  5. deploy-api-staging (needs validate-api-secrets)
     - railway up --service <staging> --dir services/mackinac-api
  6. validate-netlify-secrets (needs backend-lint)
  7. deploy-web-staging (needs validate-netlify-secrets)
     - npm run build in apps/web, netlify deploy

## Step 7: Rewrite deploy-production.yml
- Trigger: release.published
- Environment: production (manual approval required)
- Same job order as staging but:
  - db push uses -p flag (not --include-all for production safety)
  - netlify deploy uses --prod
  - railway up targets production service

## Step 8: Validate local
Before committing or pushing:
1. FE: cd apps/web && npm ci && npm run lint && npm run build
2. Supabase: cd services/mackinac-backend && deno lint supabase/functions/
3. API: cd services/mackinac-api && npm ci && build/start command works

## Step 9: Secret strategy
GitHub Environments needed:
STAGING:
  - SUPABASE_ACCESS_TOKEN
  - SUPABASE_DB_PASSWORD
  - SUPABASE_PROJECT_ID
  - NETLIFY_AUTH_TOKEN
  - NETLIFY_SITE_ID_STAGING
  - RAILWAY_TOKEN
  - RAILWAY_SERVICE_ID_STAGING (or project-level mapping)

PRODUCTION:
  - SUPABASE_ACCESS_TOKEN
  - SUPABASE_DB_PASSWORD
  - SUPABASE_PROJECT_ID (jcfjsvbdugtabrvrbvgk)
  - NETLIFY_AUTH_TOKEN
  - NETLIFY_SITE_ID_PRODUCTION
  - RAILWAY_TOKEN
  - RAILWAY_SERVICE_ID_PRODUCTION (or project-level mapping)

If unsure of values, ask the user — do NOT guess or create dummy values.

## FILES YOU MUST READ BEFORE STARTING
1. .github/workflows/pr-check.yml (current)
2. .github/workflows/deploy-staging.yml (current)
3. .github/workflows/deploy-production.yml (current)
4. services/mackinac-backend/supabase/config.toml
5. services/mackinac-backend/supabase/functions/ (scan all index.ts for patterns)
6. package.json (root)

## VALIDATION GATES (do not proceed past without passing)
- [ ] FE lint passes from apps/web/
- [ ] FE build passes from apps/web/
- [ ] Backend deno lint passes from services/mackinac-backend/
- [ ] Railway API builds/starts from services/mackinac-api/
- [ ] All workflow path references updated correctly
- [ ] No secrets committed to repo
- [ ] .github/workflows stays at root
- [ ] Explicit edge function --no-verify-jwt list present in both deploy workflows

## COMMON PITFALLS
1. Do NOT move .github/workflows into services/ — GitHub requires them at repo root
2. Do NOT change backend business logic or FE features — structural migration only
3. Do NOT upgrade package managers or toolchains
4. No --include-all on production db push. Use -p flag explicitly.
5. Railway CLI needs --service and --dir flags in monorepo context
6. Be careful with migration check script paths: services/mackinac-backend/supabase/migrations/

## IF YOU ARE UNCERTAIN
Stop and ask the user. Do not make assumptions about:
- Secret values
- Netlify site IDs
- Railway service IDs
- Railway project structure
- Whether to keep or delete old branches
- Changes to Supabase deploy logic
```
