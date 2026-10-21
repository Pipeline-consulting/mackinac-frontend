#!/usr/bin/env bash
# Stand up local Supabase (database, auth, edge functions) for Mackinac.
# Talks only to the Docker stack on this machine. Does not push, link, or
# repair the hosted project, and does not edit .env.
set -euo pipefail

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

DEV_EMAIL="dev@mackinac.org"
DEV_PASSWORD="LocalDev-mackinac-1"

require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Required command '$1' is not installed or not on PATH." >&2
    exit 1
  fi
}

require_cmd docker
require_cmd supabase
require_cmd node
require_cmd npm
require_cmd python3
require_cmd curl

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Start Docker Desktop and run this again." >&2
  exit 1
fi

echo "Starting local Supabase..."
supabase start

STATUS_ENV="$(supabase status --output env 2>/dev/null || true)"
lookup_env() {
  local key="$1"
  printf '%s\n' "$STATUS_ENV" | sed -n "s/^${key}=\"\(.*\)\"$/\1/p" | head -n 1
}

SUPABASE_URL="$(lookup_env SUPABASE_URL)"
[[ -z "$SUPABASE_URL" ]] && SUPABASE_URL="$(lookup_env API_URL)"
SUPABASE_ANON_KEY="$(lookup_env SUPABASE_ANON_KEY)"
[[ -z "$SUPABASE_ANON_KEY" ]] && SUPABASE_ANON_KEY="$(lookup_env ANON_KEY)"
[[ -z "$SUPABASE_ANON_KEY" ]] && SUPABASE_ANON_KEY="$(lookup_env PUBLISHABLE_KEY)"
SUPABASE_SERVICE_ROLE_KEY="$(lookup_env SUPABASE_SERVICE_ROLE_KEY)"
[[ -z "$SUPABASE_SERVICE_ROLE_KEY" ]] && SUPABASE_SERVICE_ROLE_KEY="$(lookup_env SERVICE_ROLE_KEY)"
[[ -z "$SUPABASE_SERVICE_ROLE_KEY" ]] && SUPABASE_SERVICE_ROLE_KEY="$(lookup_env SECRET_KEY)"

case "$SUPABASE_URL" in
  http://127.0.0.1:*|http://localhost:*) ;;
  *)
    echo "Local Supabase URL was not a loopback address. Stopping." >&2
    exit 1
    ;;
esac

if [[ -z "$SUPABASE_ANON_KEY" || -z "$SUPABASE_SERVICE_ROLE_KEY" ]]; then
  echo "Could not read the local anon or service-role key from 'supabase status'." >&2
  exit 1
fi

python3 - "$PROJECT_ROOT" "$SUPABASE_URL" "$SUPABASE_ANON_KEY" "$SUPABASE_SERVICE_ROLE_KEY" <<'PY'
import sys
from pathlib import Path

root, url, anon, service = sys.argv[1:]
root = Path(root)

def write_updates(path: Path, updates: dict) -> None:
    lines = path.read_text().splitlines() if path.exists() else []
    seen = set()
    out = []
    for line in lines:
        key = line.split("=", 1)[0] if "=" in line and not line.startswith("#") else None
        if key in updates:
            out.append(f"{key}={updates[key]}")
            seen.add(key)
        else:
            out.append(line)
    for key, value in updates.items():
        if key not in seen:
            out.append(f"{key}={value}")
    path.write_text("\n".join(out) + "\n")

write_updates(
    root / ".env.development.local",
    {
        "VITE_SUPABASE_URL": url,
        "VITE_SUPABASE_ANON_KEY": anon,
        "VITE_API_BASE_URL": "http://127.0.0.1:8000",
    },
)
write_updates(
    root / "supabase" / ".env",
    {
        "SUPABASE_URL": url,
        "SUPABASE_ANON_KEY": anon,
        "SUPABASE_SERVICE_ROLE_KEY": service,
        "MACKINAC_RESEARCH_API_URL": "http://127.0.0.1:8000",
    },
)
PY

echo "Restarting Supabase so edge functions see supabase/.env..."
supabase stop
supabase start

echo "Resetting the local database (migrations and seed)..."
RESET_FLAGS=(--local)
if supabase db reset --help 2>&1 | grep -q -- '--yes'; then
  RESET_FLAGS+=(--yes)
elif supabase db reset --help 2>&1 | grep -q -- '--force'; then
  RESET_FLAGS+=(--force)
fi
supabase db reset "${RESET_FLAGS[@]}"

echo "Creating local user ${DEV_EMAIL}..."
CREATE_BODY="$(python3 - "$DEV_EMAIL" "$DEV_PASSWORD" <<'PY'
import json, sys
email, password = sys.argv[1:]
print(json.dumps({
    "email": email,
    "password": password,
    "email_confirm": True,
    "user_metadata": {"name": "Local Dev"},
}))
PY
)"
CREATE_RESPONSE="$(curl -sS -X POST "${SUPABASE_URL}/auth/v1/admin/users" \
  -H "apikey: ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}" \
  -H "Content-Type: application/json" \
  -d "$CREATE_BODY")"
python3 - "$CREATE_RESPONSE" "$DEV_EMAIL" <<'PY'
import json, sys
raw, email = sys.argv[1:]
try:
    body = json.loads(raw)
except json.JSONDecodeError:
    print(raw[:400], file=sys.stderr)
    raise SystemExit(1)
if body.get("id") or (body.get("user") or {}).get("id"):
    print(f"Created {email}")
    raise SystemExit(0)
message = str(body.get("msg") or body.get("message") or body.get("error_description") or "")
if "already" in message.lower() or body.get("error_code") == "email_exists":
    print(f"{email} already exists")
    raise SystemExit(0)
print(message or "Could not create the local user", file=sys.stderr)
raise SystemExit(1)
PY

DB_CONTAINER="supabase_db_jcfjsvbdugtabrvrbvgk"
if ! docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
  echo "Local database container ${DB_CONTAINER} is not running." >&2
  exit 1
fi
docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 \
  < supabase/seed_dev.sql

echo "Installing npm dependencies..."
npm install

echo "Checking the local edge function..."
HTTP_CODE="$(curl -sS -o /tmp/mackinac-local-fn.json -w '%{http_code}' \
  -X POST "${SUPABASE_URL}/functions/v1/send-otp" \
  -H "apikey: ${SUPABASE_ANON_KEY}" \
  -H "Authorization: Bearer ${SUPABASE_ANON_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"email":"dev@mackinac.org"}' || true)"
if [[ "$HTTP_CODE" == "404" || -z "$HTTP_CODE" ]]; then
  echo "send-otp did not respond from the local stack (HTTP ${HTTP_CODE:-none})." >&2
  exit 1
fi
echo "send-otp responded with HTTP ${HTTP_CODE} (a missing Resend key is fine)."

echo
echo "Local Supabase is ready."
echo "  API:    ${SUPABASE_URL}"
echo "  Studio: http://127.0.0.1:54323"
echo "  Login:  ${DEV_EMAIL}"
echo "  Password: ${DEV_PASSWORD}"
echo
echo "Next, in mackinac-backend: ./scripts/bootstrap-local.sh"
echo "Then: npm run dev"
