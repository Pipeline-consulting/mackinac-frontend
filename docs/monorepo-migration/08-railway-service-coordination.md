# 08 — Railway Service Coordination

## Infrastructure Discovery (2026-05-25)

Railway GraphQL API queried with project token. Infrastructure layout confirmed:

### Railway Project: `mackinac`

- **Project ID:** `21ed0b2a-23e4-4d68-bdb5-100f667bd6ed`
- **URL:** https://mackinac-backend-production.up.railway.app

### Environments

| Environment | ID | Note |
|-------------|-----|------|
| `staging` | `3d2e5688-318f-49f4-b33a-43696d0884c1` | Active |
| `production` | `5ab47c11-0454-4d60-b9cb-1064271f8ef2` | Active |

### Services

| Service | ID | Purpose | Dockerfile | Retire? |
|---------|-----|---------|------------|---------|
| `Mackinac-backend` | `a5e767f4-572e-433b-a952-b044718f0dbe` | FastAPI REST API | `Dockerfile` | Keep |
| `Mackinac Worker` | `8b100940-2881-4506-bb71-07dff168062e` | Background task worker | `Dockerfile.tasks_worker` | Keep |
| `mackinaw-center` | `b25378b1-1037-4a0f-9476-a1d2bc5cf188` | Frontend (Vite) staging | Native Node build | **RETIRE** |

### Deploy History

- `Mackinac-backend` last deploy: 2026-05-25 15:54 UTC ✅
- `Mackinac Worker` last deploy: 2026-05-25 15:54 UTC ✅
- `mackinaw-center` last deploy: 2026-05-25 17:02 UTC ✅ (final deploy before retirement)

---

## Target Deploy Model

### GitHub Actions → Railway CLI (v3+)

**Deploy commands:**

```bash
# API Service
railway up services/backend --path-as-root \
  --service a5e767f4-572e-433b-a952-b044718f0dbe \
  --environment staging \
  --project 21ed0b2a-23e4-4d68-bdb5-100f667bd6ed \
  --message "staging deploy $GITHUB_SHA"

# Worker Service
railway up services/backend --path-as-root \
  --service 8b100940-2881-4506-bb71-07dff168062e \
  --environment staging \
  --project 21ed0b2a-23e4-4d68-bdb5-100f667bd6ed
```

### Why `--path-as-root`?

Without `--path-as-root`, Railway uploads the entire monorepo root and looks for `Dockerfile` there. Since our Dockerfiles moved to `services/backend/`, we need `--path-as-root` so Railway treats `services/backend/` as the archive root.

---

## Required Secrets (GitHub Environments)

| Secret | Environment | Value Source |
|--------|-------------|--------------|
| `RAILWAY_TOKEN` | `staging` + `production` | Personal token from https://railway.app/account/tokens |
| `RAILWAY_SERVICE_ID_API` | `staging` + `production` | `a5e767f4-572e-433b-a952-b044718f0dbe` |
| `RAILWAY_SERVICE_ID_WORKER` | `staging` + `production` | `8b100940-2881-4506-bb71-07dff168062e` |
| `SUPABASE_ACCESS_TOKEN` | `staging` + `production` | Supabase personal access token |
| `SUPABASE_PROJECT_ID` | `staging` | `cbhbaoloniafavgnqcqv` |
| `SUPABASE_PROJECT_ID` | `production` | `jcfjsvbdugtabrvrbvgk` |
| `SUPABASE_DB_PASSWORD` | `staging` + `production` | Project-specific DB password |
| `NETLIFY_AUTH_TOKEN` | `staging` + `production` | Netlify personal token |
| `NETLIFY_SITE_ID_STAGING` | `staging` | Netlify staging site ID |
| `NETLIFY_SITE_ID_PRODUCTION` | `production` | Netlify production site ID |

---

## Pre-Cutover Actions

### 1. Disable Railway Auto-Deploy

In Railway dashboard → `mackinac` project:
- `Mackinac-backend` → Settings → Disable auto-deploy
- `Mackinac Worker` → Settings → Disable auto-deploy
- `mackinaw-center` → Settings → Disable auto-deploy (or delete service after Netlify staging confirmed)

### 2. Generate Personal Token

1. Go to https://railway.app/account/tokens
2. Create token named `mackinac-github-actions`
3. Copy token value (shown once only)
4. Add to GitHub secrets (both `staging` and `production` environments)

### 3. Verify Service Dockerfile Paths

In Railway dashboard:
- `Mackinac-backend` → Settings → Build → Confirm Dockerfile path = `./Dockerfile`
- `Mackinac Worker` → Settings → Build → Confirm Dockerfile path = `./Dockerfile.tasks_worker`

With `--path-as-root services/backend`, Railway will find these files at the archive root.

### 4. Set Staging Env Vars

Ensure `Mackinac-backend` staging environment has:
- `SUPABASE_URL` → staging Supabase URL
- `SUPABASE_KEY` → staging anon key
- `SUPABASE_SERVICE_ROLE_KEY` → staging service role key
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `PINECONE_API_KEY`
- Other API-required vars

---

## Monorepo Workflow Integration

### Deploy Staging

```yaml
  deploy-api-staging:
    needs: validate-staging-secrets
    runs-on: ubuntu-latest
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - run: npm install -g @railway/cli
      - run: |
          railway up services/backend --path-as-root \
            --service "${{ secrets.RAILWAY_SERVICE_ID_API }}" \
            --environment staging \
            --project 21ed0b2a-23e4-4d68-bdb5-100f667bd6ed \
            --message "staging deploy ${{ github.sha }}"
        env:
          RAILWAY_TOKEN: ${{ secrets.RAILWAY_TOKEN }}

  deploy-worker-staging:
    needs: validate-staging-secrets
    runs-on: ubuntu-latest
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - run: npm install -g @railway/cli
      - run: |
          railway up services/backend --path-as-root \
            --service "${{ secrets.RAILWAY_SERVICE_ID_WORKER }}" \
            --environment staging \
            --project 21ed0b2a-23e4-4d68-bdb5-100f667bd6ed \
            --message "staging deploy ${{ github.sha }}"
        env:
          RAILWAY_TOKEN: ${{ secrets.RAILWAY_TOKEN }}
```

### Deploy Production

Same pattern but `--environment production`, gated by manual approval.

---

## Fallback / Rollback

| Scenario | Action |
|----------|--------|
| Railway deploy fails | Last successful deployment remains running. Fix code, push new PR, retry. |
| Manual rollback | Railway dashboard → service → select previous deployment → "Redeploy". |
| Emergency revert | Revert commit on `main`, push, staging redeploys automatically. |
| Old repo fallback | Re-enable Railway auto-deploy on old `mackinac-backend` repo temporarily. |

---

## Retirement Checklist

After 2 successful monorepo deploys:
- [ ] Archive old `Pipeline-consulting/mackinac-backend` repo
- [ ] Delete `mackinaw-center` Railway service (if not already done)
- [ ] Delete Railway auto-deploy git connection to old repo
- [ ] Update `CLAUDE.md` with new service names
