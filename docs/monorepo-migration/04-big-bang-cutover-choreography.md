# 04 — Cutover Choreography (Trunk-Based)

## Branch Strategy

- Migration branch: `chore/monorepo-merge-supabase-railway`
- Trunk branch: `main` only
- All PRs merge into `main`
- Cutover window merges restricted to migration/hotfix PRs only

## Deployment Strategy

- Merge/push to `main` → **staging deploy** (FE + Supabase + Railway)
- GitHub Release `published` → **production deploy** (FE + Supabase + Railway)
- Production deploy requires manual approval in GitHub `production` environment

## Pre-Cutover Timeline

### T-24h

- Announce freeze window to the team
- Verify all GitHub environments + secrets
  - `staging`: Supabase, Netlify, Railway tokens present
  - `production`: Supabase, Netlify, Railway tokens present
- Confirm production environment has required manual approval
- Confirm release workflow trigger is `release.published`
- Verify Supabase staging project has all migrations applied
- Verify Railway staging service is configured for `services/mackinac-api/` directory

### T-12h

- Rebase migration branch on latest `main`
- Run full validation:
  - `cd apps/web && npm ci && npm run lint && npm run build`
  - `cd services/mackinac-backend && deno lint supabase/functions/`
  - `cd services/mackinac-api && npm ci && npm run [build|start]` (verify)
- Confirm Netlify staging site ID is correct
- Confirm Railway staging service ID is correct

### T-2h

- Final go/no-go review
- Validate rollback owner and communication channel
- Ensure old backend repo is still deployable as fallback

## Cutover Day

### T0 — Merge to `main` (Staging Deploy)

1. Merge migration PR → `main`
2. Observe staging deploy workflow (triggered by push/merge to `main`)
3. Validate:
   - Supabase staging deploy success (migrations + edge functions)
   - Railway staging deploy success
   - FE staging deploy success (Netlify)

**Gate A:** staging smoke tests must pass before creating/publishing a production release.

### T0 + 30–60m — Staging Validation Window

- FE health checks (load/login/key page)
- Supabase critical path checks (auth, edge function)
- Railway API health check
- Confirm expected deploy logs and no abnormal failures

If any failure: revert on `main`, stop release, fix-forward later. Do NOT proceed to production release.

### T0 + 60m+ — Production via GitHub Release

1. Create release tag from validated commit on `main`
2. Publish GitHub Release
3. Production workflow starts from release event
4. Manually approve production deployment in GitHub UI
5. Deploy FE + Supabase + Railway to production

**Gate B:** production smoke tests must pass.

### T0 + 90m — Deploy Source Switch

- Disable Netlify auto git deploy (if still enabled)
- Confirm GitHub Actions is sole deploy source for FE
- Confirm Railway staging + production deploys originate from GitHub Actions only

## Post-Cutover Stabilization (24–48h)

- Monitor FE health/errors/perf
- Monitor Supabase edge function logs and database
- Monitor Railway API logs and health
- Keep old backend deploy path available (`Pipeline-consulting/mackinac-backend` repo)
- Require 2 successful monorepo deploys before retiring old fallback

## Rollback Choreography

### If staging fails

- Revert migration merge on `main`
- Trigger staging redeploy from previous known-good commit
- Re-run baseline checks
- Prepare fix-forward PR

### If production fails

- Revert bad commit(s) on `main`
- Trigger staging redeploy from last known-good commit
- Create and publish corrective release from known-good commit
- FE emergency: temporarily re-enable Netlify auto deploy or manual deploy from known-good bundle
- Supabase emergency: old backend repo deploy path available until 2 successful deploys
- Railway emergency: use Railway dashboard to promote previous deployment or rollback

## Ownership Matrix

| Role | Owner |
|------|-------|
| Release commander | repo owner/dev |
| Production approver | repo owner/dev |
| Rollback authority | repo owner/dev (immediate) |
| Staging validation | repo owner/dev |
| Railway service coordination | repo owner/dev |
