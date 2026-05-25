# Railway Operations Skill

Query Railway infrastructure (projects, services, deployments, logs, env vars) using the GraphQL Management API with your personal token.

## Requirements

- `RAILWAY_PERSONAL_TOKEN` env var (or pass explicitly)

## Usage

All commands use the Railway GraphQL endpoint: `https://backboard.railway.app/graphql/v2`

---

### List Projects

```bash
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"query": "query { projects { edges { node { name id } } } }"}' | jq '.data.projects.edges[].node'
```

### List Services in a Project

```bash
PROJECT_ID="21ed0b2a-23e4-4d68-bdb5-100f667bd6ed"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"query\": \"query { project(id: \\\"$PROJECT_ID\\\") { name services { edges { node { name id } } } environments { edges { node { name id } } } } }\"}" | jq '.data.project'
```

### Get Latest Deployments for a Service

```bash
SERVICE_ID="a5e767f4-572e-433b-a952-b044718f0dbe"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"query\": \"query { service(id: \\\"$SERVICE_ID\\\") { name deployments(last: 5) { edges { node { id status createdAt } } } } }\"}" | jq '.data.service.deployments.edges[].node'
```

### Get Service Details (with domains)

```bash
SERVICE_ID="a5e767f4-572e-433b-a952-b044718f0dbe"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"query\": \"query { service(id: \\\"$SERVICE_ID\\\") { name serviceInstances { edges { node { domains { ... on ServiceDomain { domain } } environmentId } } } } }\"}" | jq '.data.service'
```

### Get Deployment Logs

```bash
DEPLOYMENT_ID="YOUR_DEPLOYMENT_ID"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"query\": \"query { deployment(id: \\\"$DEPLOYMENT_ID\\\") { id status } }\"}" | jq '.data.deployment'
```

### Update Environment Variables

```bash
# Set/update a single variable
ENVIRONMENT_ID="3d2e5688-318f-49f4-b33a-43696d0884c1"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "mutation($input: VariableCollectionUpsertInput!) { variableCollectionUpsert(input: $input) }",
    "variables": {
      "input": {
        "environmentId": "'$ENVIRONMENT_ID'",
        "projectId": "21ed0b2a-23e4-4d68-bdb5-100f667bd6ed",
        "serviceId": "a5e767f4-572e-433b-a952-b044718f0dbe",
        "variables": {
          "MY_VAR": "my_value"
        }
      }
    }
  }'
```

### Get Environment Variables

```bash
ENVIRONMENT_ID="5ab47c11-0454-4d60-b9cb-1064271f8ef2"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"query\": \"query { variables(projectId: \\\"21ed0b2a-23e4-4d68-bdb5-100f667bd6ed\\\", environmentId: \\\"$ENVIRONMENT_ID\\\") { edges { node { name } } } }\"}" | jq '.data.variables.edges[].node.name'
```

### Disconnect Service from Old Repo

```bash
SERVICE_ID="a5e767f4-572e-433b-a952-b044718f0dbe"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"query\": \"mutation { serviceDisconnect(id: \\\"$SERVICE_ID\\\") }\"}"
```

### Connect Service to New Repo

```bash
SERVICE_ID="a5e767f4-572e-433b-a952-b044718f0dbe"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"query\": \"mutation { serviceConnect(id: \\\"$SERVICE_ID\\\", input: {repo: \\\"Pipeline-consulting/mackinac-frontend\\\", branch: \\\"main\\\"}) }\"}"
```

### Redeploy Latest Deployment

```bash
SERVICE_ID="a5e767f4-572e-433b-a952-b044718f0dbe"
curl -s -X POST https://backboard.railway.app/graphql/v2 \
  -H "Authorization: Bearer $RAILWAY_PERSONAL_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"query\": \"mutation { deploymentRedeploy(id: \\\"$SERVICE_ID\\\") }\"}"
```

## Mackinac-specific IDs

| Resource | ID | Name |
|----------|-----|------|
| Project | `21ed0b2a-23e4-4d68-bdb5-100f667bd6ed` | `mackinac` |
| Staging env | `3d2e5688-318f-49f4-b33a-43696d0884c1` | `staging` |
| Production env | `5ab47c11-0454-4d60-b9cb-1064271f8ef2` | `production` |
| API Service | `a5e767f4-572e-433b-a952-b044718f0dbe` | `Mackinac-backend` |
| Worker Service | `8b100940-2881-4506-bb71-07dff168062e` | `Mackinac Worker` |
| Frontend Service | `b25378b1-1037-4a0f-9476-a1d2bc5cf188` | `mackinaw-center` |
