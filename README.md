# Mackinaw Center - Monorepo

A monorepo for the Mackinaw Center regulatory compliance platform, utilizing a trunk-based deployment model.

## Repository Structure

- `apps/web`: React-based frontend dashboard.
- `services/mackinac-backend`: Supabase backend (migrations, edge functions).

## Deployment (Trunk-Based)

This project uses GitHub Actions for continuous delivery:

1.  **Staging**: Every push to `main` is automatically deployed to the staging Supabase project and Netlify.
2.  **Production**: Creating a GitHub Release triggers a deployment to the production Supabase project and Netlify.

### Required GitHub Secrets

| Secret | Description |
| :--- | :--- |
| `SUPABASE_ACCESS_TOKEN` | Your Supabase CLI access token |
| `SUPABASE_DB_PASSWORD` | Database password for the linked project |
| `SUPABASE_PROJECT_ID` | Project reference (differs per env) |
| `NETLIFY_AUTH_TOKEN` | Personal access token for Netlify |
| `NETLIFY_SITE_ID_STAGING` | Site ID for staging |
| `NETLIFY_SITE_ID_PRODUCTION` | Site ID for production |

## Getting Started

### Prerequisites
- Node.js (v20+)
- Supabase CLI

### Development

```bash
# Install dependencies at root
npm install

# Run frontend development
npm run web:dev

# Work on Supabase (in services/mackinac-backend)
supabase start
```

## Technologies

- **Frontend**: React 18, TypeScript, Vite, TanStack Query, Tailwind CSS, shadcn/ui.
- **Backend**: Supabase (PostgreSQL, Auth, Edge Functions, RLS).
