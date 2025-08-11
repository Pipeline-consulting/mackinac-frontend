#!/bin/sh

echo "Injecting runtime environment variables..."

# Create the env-config.js file with actual environment variables
cat > /usr/share/nginx/html/env-config.js << EOL
window.env = {
  VITE_SUPABASE_URL: "${VITE_SUPABASE_URL}",
  VITE_SUPABASE_ANON_KEY: "${VITE_SUPABASE_ANON_KEY}"
};
EOL

echo "Environment variables injected successfully"

# Execute the main command
exec "$@"