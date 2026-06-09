# Docker Setup for Mackinaw Center

This document explains how to run the Mackinaw Center application using Docker.

## Prerequisites

- Docker
- Docker Compose
- `.env` file with required environment variables

## Environment Variables

Make sure you have a `.env` file in the project root with:

```env
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Running the Application

### Development Mode

For development with hot reload:

```bash
# Build and start development container
docker compose -f docker-compose.dev.yml up --build

# Or run in background
docker compose -f docker-compose.dev.yml up -d --build
```

The application will be available at:
- http://localhost:8080 (from the host machine)
- http://0.0.0.0:8080 (accessible from any network interface)
- http://<your-host-ip>:8080 (accessible from other machines on the network)

### Production Mode

For production build:

```bash
# Build and start production container
docker compose up --build

# Or run in background
docker compose up -d --build
```

The application will be available at:
- http://localhost:8080 (from the host machine)
- http://0.0.0.0:8080 (accessible from any network interface)
- http://<your-host-ip>:8080 (accessible from other machines on the network)

## Docker Commands

### Build Only

```bash
# Build production image
docker build -t mackinaw-center .

# Build development image
docker build -f Dockerfile.dev -t mackinaw-center-dev .
```

### Run Containers

```bash
# Run production container
docker run -p 0.0.0.0:8080:8080 --env-file .env mackinaw-center

# Run development container with volume mounts
docker run -p 0.0.0.0:8080:8080 --env-file .env -v $(pwd):/app -v /app/node_modules mackinaw-center-dev
```

### Stop and Clean Up

```bash
# Stop containers
docker compose down

# Stop and remove volumes
docker compose down -v

# Remove images
docker rmi mackinaw-center mackinaw-center-dev
```

## Environment Variables in Docker

The application uses a runtime environment variable injection system:

1. **Development**: Environment variables are passed directly to the Vite dev server
2. **Production**: Environment variables are injected into a `env-config.js` file at container startup

This ensures that:
- Environment variables can be changed without rebuilding the image
- The same image can be used across different environments
- Secrets are not baked into the build

## Troubleshooting

### Container won't start
- Check if port 8080 is already in use
- Verify environment variables are properly set in `.env`

### Environment variables not working
- Check that `.env` file exists and has correct values
- Verify the container has read access to the `.env` file

### Development hot reload not working
- Ensure you're using the development docker-compose file
- Check that volume mounts are properly configured

## Production Considerations

- The production image uses nginx for serving static files
- Gzip compression is enabled for better performance
- Security headers are configured
- Static assets are cached for 1 year
- Server binds to 0.0.0.0:8080 making it accessible from any network interface.
