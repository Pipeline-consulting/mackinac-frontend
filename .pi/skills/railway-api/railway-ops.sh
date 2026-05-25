#!/usr/bin/env bash
# railway-ops.sh - Helper script for Railway operations using GraphQL API
# Usage: RAILWAY_PERSONAL_TOKEN=xxx ./railway-ops.sh <command>
#
# Commands:
#   list-projects          - List all Railway projects
#   list-services <proj-id> - List services in a project
#   list-deploys <svc-id>   - List recent deployments for a service
#   get-env <env-id>         - List environment variables
#   set-env <env-id> <svc-id> <name> <value> - Set an env var
#   disconnect <svc-id>      - Disconnect service from repo
#   connect <svc-id> <repo>  - Connect service to a GitHub repo
#   deploy <env-id> <svc-id> [commit-sha] - Trigger a deploy
#   status <deploy-id>       - Get deployment status

RAILWAY_GQL="https://backboard.railway.app/graphql/v2"
TOKEN="${RAILWAY_PERSONAL_TOKEN:-${1}}"

if [ -z "$TOKEN" ]; then
  echo "Error: Set RAILWAY_PERSONAL_TOKEN env var"
  exit 1
fi

api_call() {
  local query="$1"
  curl -s -X POST "$RAILWAY_GQL" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d "{\"query\": \"$query\"}"
}

cmd="${2:-$1}"
shift 2 2>/dev/null || true

case "$cmd" in
  list-projects)
    api_call 'query { projects { edges { node { name id } } } }' | jq '.data.projects.edges[].node'
    ;;
  list-services)
    PROJECT_ID="${1:-21ed0b2a-23e4-4d68-bdb5-100f667bd6ed}"
    api_call "query { project(id: \"$PROJECT_ID\") { name services { edges { node { name id } } } environments { edges { node { name id } } } } }" | jq '.data.project'
    ;;
  list-deploys)
    SERVICE_ID="${1:-a5e767f4-572e-433b-a952-b044718f0dbe}"
    api_call "query { service(id: \"$SERVICE_ID\") { name deployments(last: 5) { edges { node { id status createdAt } } } } }" | jq '.data.service.deployments.edges[].node'
    ;;
  get-env)
    ENV_ID="${1:-3d2e5688-318f-49f4-b33a-43696d0884c1}"
    api_call "query { variables(projectId: \"21ed0b2a-23e4-4d68-bdb5-100f667bd6ed\", environmentId: \"$ENV_ID\") { edges { node { name } } } }" | jq '.data.variables.edges[].node.name'
    ;;
  set-env)
    ENV_ID="$1"
    SVC_ID="$2"
    VAR_NAME="$3"
    VAR_VALUE="$4"
    api_call "mutation { variableUpsert(input: {environmentId: \"$ENV_ID\", serviceId: \"$SVC_ID\", name: \"$VAR_NAME\", value: \"$VAR_VALUE\"}) { name value } }" | jq '.'
    ;;
  disconnect)
    SVC_ID="${1:-a5e767f4-572e-433b-a952-b044718f0dbe}"
    api_call "mutation { serviceDisconnect(id: \"$SVC_ID\") }" | jq '.'
    ;;
  connect)
    SVC_ID="$1"
    REPO="${2:-Pipeline-consulting/mackinac-frontend}"
    BRANCH="${3:-main}"
    api_call "mutation { serviceConnect(id: \"$SVC_ID\", input: {repo: \"$REPO\", branch: \"$BRANCH\"}) { name } }" | jq '.'
    ;;
  deploy)
    ENV_ID="$1"
    SVC_ID="$2"
    COMMIT_SHA="$3"
    if [ -n "$COMMIT_SHA" ]; then
      api_call "mutation { serviceInstanceDeployV2(commitSha: \"$COMMIT_SHA\", environmentId: \"$ENV_ID\", serviceId: \"$SVC_ID\") }" | jq '.'
    else
      api_call "mutation { serviceInstanceDeployV2(environmentId: \"$ENV_ID\", serviceId: \"$SVC_ID\") }" | jq '.'
    fi
    ;;
  status)
    DEPLOY_ID="$1"
    api_call "query { deployment(id: \"$DEPLOY_ID\") { id status } }" | jq '.'
    ;;
  *)
    echo "Usage: RAILWAY_PERSONAL_TOKEN=xxx railway-ops.sh <command> [args]"
    echo ""
    echo "Commands:"
    echo "  list-projects"
    echo "  list-services [project-id]"
    echo "  list-deploys [service-id]"
    echo "  get-env [env-id]"
    echo "  set-env <env-id> <svc-id> <name> <value>"
    echo "  disconnect <svc-id>"
    echo "  connect <svc-id> <repo> [branch]"
    echo "  deploy <env-id> <svc-id> [commit-sha]"
    echo "  status <deploy-id>"
    echo ""
    echo "Mackinac Project ID: 21ed0b2a-23e4-4d68-bdb5-100f667bd6ed"
    echo "Mackinac Staging:    3d2e5688-318f-49f4-b33a-43696d0884c1"
    echo "Mackinac Production: 5ab47c11-0454-4d60-b9cb-1064271f8ef2"
    echo "API Service ID:      a5e767f4-572e-433b-a952-b044718f0dbe"
    echo "Worker Service ID:   8b100940-2881-4506-bb71-07dff168062e"
    ;;
esac
