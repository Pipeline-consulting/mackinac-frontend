# 08 — Railway Service Coordination

## Background

Mackinac's REST API (`https://mackinac-backend-production.up.railway.app`) is part of the same `mackinac-backend` repository but is NOT yet imported into the monorepo. This document covers how to bring it under the monorepo's CI/CD control.

## Target Structure

```txt
services/mackinac-api/
  package.json                # Railway service dependencies and scripts
  src/
    index.ts or index.js      # Entry point (TBD from source repo)
    ...routes, middleware, etc
  tsconfig.json               # If TypeScript
  Dockerfile                  # If Railway uses custom build
  .railway/                   # Railway config (if present in source)
```

## Import Steps

1. **Clone or inspect the external repo:**
   ```bash
   git clone https://github.com/Pipeline-consulting/mackinac-backend /tmp/mackinac-backend-source
   ```

2. **Identify Railway-specific files:**
   - `package.json` and `package-lock.json` or `yarn.lock`
   - `src/` or `dist/` directory
   - `Dockerfile` or `railway.toml`
   - Environment variable references (`.env.example` or docs)
   - Any build scripts or health check endpoints

3. **Copy into monorepo:**
   - Copy the Railway service code into `services/mackinac-api/`
   - Do NOT copy Supabase files (those stay in `services/mackinac-backend/`)
   - Do NOT copy `.git/`, `node_modules/`, `.github/workflows/` from old repo
   - Update any relative path references if needed

4. **Root workspace inclusion:**
   - Ensure `package.json` in `services/mackinac-api/` exists
   - Root `package.json` workspaces already covers `services/*`
   - Run `npm install` at root to hoist shared deps (if applicable)

## Railway Deploy Strategy

### Method: GitHub Actions → Railway CLI

We will deploy via Railway CLI inside GitHub Actions (not via Railway auto-deploy from git). This gives us:
- Trunk-based control (push to `main` → staging, release → production)
- Explicit staging vs production service targeting
- No ambiguity about monorepo subdirectory deploy

### Required Secrets (per GitHub Environment)

| Secret | Staging Value | Production Value |
|--------|---------------|------------------|
| `RAILWAY_TOKEN` | Railway personal token | Railway personal token |
| `RAILWAY_SERVICE_ID` | Staging service ID | Production service ID |

Alternative: use `RAILWAY_PROJECT_ID` + service name if IDs are hard to manage.

### Install Railway CLI in Actions

```yaml
- name: Install Railway CLI
  run: npm install -g @railway/cli
```

### Deploy Command

```bash
railway up --service "$RAILWAY_SERVICE_ID" --dir services/mackinac-api --no-git
```

Or if using project + service name:
```bash
railway up --project "$RAILWAY_PROJECT_ID" --service "mackinac-api" --dir services/mackinac-api --no-git
```

## Railway Staging Service Setup

1. Create a new Railway project (or service within existing project) for staging.
2. Set the deploy source to "CLI" (disable auto-deploy from git if enabled).
3. Configure environment variables on the Railway staging service:
   - `SUPABASE_URL` (staging Supabase URL)
   - `SUPABASE_SERVICE_ROLE_KEY` (staging)
   - Any other API-required env vars
4. Set `RAILWAY_ROOT_DIR` or ensure the service knows to build from the `services/mackinac-api/` subdirectory.
5. Test a manual deploy from local to verify:
   ```bash
   cd /path/to/monorepo
   railway login
   railway up --service <staging-id> --dir services/mackinac-api
   ```

## Railway Production Service Setup

1. Existing production service is `mackinac-backend-production.up.railway.app`.
2. If Railway project auto-deploys from the old `mackinac-backend` repo:
   - Temporarily disable auto-deploy
   - Switch to CLI-only deploys
   - Ensure `RAILWAY_TOKEN` has access
3. Configure production env vars matching current production settings.
4. After first successful monorepo deploy, retire the old git connection.

## Monorepo Workflow Integration

### In deploy-staging.yml

```yaml
  deploy-api-staging:
    needs: validate-api-secrets
    runs-on: ubuntu-latest
    environment: staging
    steps:
      - uses: actions/checkout@v4
      - name: Install Railway CLI
        run: npm install -g @railway/cli
      - name: Deploy to Railway Staging
        run: railway up --service "${{ secrets.RAILWAY_SERVICE_ID_STAGING }}" --dir services/mackinac-api --no-git
        env:
          RAILWAY_TOKEN: ${{ secrets.RAILWAY_TOKEN }}
```

### In deploy-production.yml

Same pattern but with `RAILWAY_SERVICE_ID_PRODUCTION`. Deploy this job inside the `production` environment so it waits for manual approval.

## Fallback / Rollback

- Railway dashboard can trigger manual rollbacks to previous deployments.
- Keep old `mackinac-backend` repo deployable until 2 successful Railway deploys from monorepo.
- If Railway CLI deploy fails, the service continues running the last successful deployment.

## Open Questions (to resolve before cutover)

1. What is the Railway service stack? (Node/Express/Fastify? TypeScript?)
2. Does the Railway service have a Dockerfile or use a standard Node build?
3. What env vars does the Railway service need at runtime?
4. Does the Railway service have a `/health` endpoint we can use for smoke tests?
5. Is the Railway project one project with two services (staging + prod), or two separate projects?
6. Does Railway auto-deploy from the old repo right now? If so, disable it before cutover.
