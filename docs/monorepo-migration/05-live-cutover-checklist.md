# 05 — Live Cutover Checklist

Use this checklist during release execution. Do not skip gates.

---

## A) Pre-Flight (T-24h to T-2h)

- [ ] Freeze window announced
- [ ] Migration PR approved and ready
- [ ] GitHub environments exist: `staging`, `production`
- [ ] Production environment requires manual approval
- [ ] Staging secrets verified (Supabase + Netlify + Railway)
- [ ] Production secrets verified (Supabase + Netlify + Railway)
- [ ] Release workflow trigger verified (`release.published`)
- [ ] Rollback owner confirmed (repo owner/dev)
- [ ] Communication channel confirmed for release updates
- [ ] Old backend repo still deployable confirmed
- [ ] Supabase staging project linked and migrations pushed at least once
- [ ] Railway staging service configured for `services/mackinac-api/` subdirectory

---

## B) Stage 1 — Staging Cutover (`main` push/merge)

### Merge + Deploy
- [ ] Merge migration PR into `main`
- [ ] Staging deploy workflow starts automatically
- [ ] Supabase staging deploy succeeds (migrations + edge functions)
- [ ] Railway staging deploy succeeds
- [ ] FE staging deploy succeeds (Netlify)
- [ ] Staging FE URL accessible

### Staging Smoke Tests
- [ ] FE home/app loads without errors
- [ ] Auth/login critical path works
- [ ] Key API-backed page loads expected data
- [ ] One critical Supabase edge function path validated
- [ ] Railway API health check responds
- [ ] No unexpected errors in deploy logs

### Gate A (must pass)
- [ ] **Gate A PASS**: staging is fully healthy

> If Gate A fails: stop release, revert on `main`, fix-forward, retry later.

---

## C) Stage 2 — Production Cutover (GitHub Release)

### Release + Deploy
- [ ] Create release tag from validated `main` commit
- [ ] Publish GitHub Release
- [ ] Production workflow starts from release event
- [ ] Manual production approval requested
- [ ] Manual production approval granted
- [ ] Supabase production deploy succeeds
- [ ] Railway production deploy succeeds
- [ ] FE production deploy succeeds
- [ ] Production FE URL accessible

### Production Smoke Tests
- [ ] FE loads cleanly
- [ ] Auth/login critical path works
- [ ] Key API-backed page works
- [ ] One critical Supabase edge function path validated
- [ ] Railway API health check responds
- [ ] No high-severity errors in logs

### Gate B (must pass)
- [ ] **Gate B PASS**: production healthy

---

## D) Deploy Source-of-Truth Switch

Perform only after Gate B passes.

- [ ] Disable Netlify auto-deploy from Git
- [ ] Confirm FE deploys originate from GitHub Actions only
- [ ] Confirm no duplicate deploy triggers in Netlify logs
- [ ] Confirm Railway production deploy originated from GitHub Actions

---

## E) Stabilization (24–48h)

- [ ] Monitor FE health/errors/perf
- [ ] Monitor Supabase edge function logs and database
- [ ] Monitor Railway API logs and health
- [ ] Keep old backend deploy-capable fallback active
- [ ] Successful monorepo deploy count: `__ / 2`
- [ ] After 2 successful monorepo deploys, retire old backend fallback

---

## F) Rollback Quick Actions

### If staging fails
- [ ] Revert migration commit(s) on `main`
- [ ] Pause release publishing
- [ ] Create fix-forward branch/PR

### If production fails
- [ ] Revert bad commit(s) on `main`
- [ ] Trigger staging redeploy from previous known-good commit
- [ ] Publish corrective release from known-good commit
- [ ] FE emergency: re-enable Netlify auto deploy temporarily or manual deploy
- [ ] Railway emergency: rollback via Railway dashboard
- [ ] Supabase emergency: use old backend repo deploy path until stable

---

## Release Sign-Off

- [ ] Staging validated on `main` first
- [ ] Production approved and validated via release pipeline
- [ ] Deploy source switched to GitHub Actions for FE + Railway
- [ ] Rollback readiness preserved during observation window
- [ ] Final release note posted
