# Build stage
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY . .

# Build the application
RUN npm run build

# Production stage
FROM nginx:alpine AS production

# Copy custom nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy built application from build stage
COPY --from=builder /app/dist /usr/share/nginx/html

# Create a script to inject environment variables at runtime
RUN cat > /docker-entrypoint.sh << 'EOF'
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
exec "$@"
EOF

RUN chmod +x /docker-entrypoint.sh

# Expose port 8080
EXPOSE 8080

# Start nginx with environment variable injection
ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["nginx", "-g", "daemon off;"]