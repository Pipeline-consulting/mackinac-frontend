#!/bin/sh

echo "Injecting runtime environment variables..."

# Create the env-config.js file with actual environment variables
cat > /usr/share/nginx/html/env-config.js << EOL
window.env = {
  VITE_API_BASE_URL: "${VITE_API_BASE_URL}",
  VITE_WS_URL: "${VITE_WS_URL}",
  VITE_SUPABASE_URL: "${VITE_SUPABASE_URL}",
  VITE_SUPABASE_ANON_KEY: "${VITE_SUPABASE_ANON_KEY}",
  VITE_CHAT_MODELS: "${VITE_CHAT_MODELS}",
  VITE_SENTRY_DSN: "${VITE_SENTRY_DSN}",
  VITE_SENTRY_ENVIRONMENT: "${VITE_SENTRY_ENVIRONMENT}",
  VITE_SENTRY_RELEASE: "${VITE_SENTRY_RELEASE}",
  VITE_ENABLE_AGENTIC_CHAT: "${VITE_ENABLE_AGENTIC_CHAT}"
};
EOL

echo "Environment variables injected successfully"

# Execute the main command
exec "$@"