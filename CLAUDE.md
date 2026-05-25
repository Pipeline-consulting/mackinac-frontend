# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Mackinaw Center is a React-based regulatory compliance platform. This is a **monorepo** following a trunk-based deployment model:
- **Frontend**: `apps/web` (Vite + React 18 + TS)
- **Backend**: `services/mackinac-backend` (Supabase Edge Functions + migrations)

## Commands

### Development (Monorepo)
```bash
npm install          # Install dependencies at root
npm run web:dev      # Start frontend dev server
npm run web:build    # Build frontend
npm run web:lint     # Run ESLint on frontend
```

### Frontend Specific (in apps/web)
```bash
npm run dev          # Start development server on port 8080
npm run build        # Production build
npm run build:dev    # Development build
npm run lint         # Run ESLint
```

### Backend Specific (in services/mackinac-backend)
```bash
supabase start       # Start local Supabase
supabase functions serve # Serve edge functions locally
```

## Architecture

### Application Structure

**Frontend**: `apps/web`
**Backend**: `services/mackinac-backend` (Supabase)

### Deployment Workflow (Trunk-Based)

- **PRs to main**: Triggers `pr-check.yml` (linting, build verification)
- **Push to main**: Triggers `deploy-staging.yml` (Deploys to Staging Supabase and Netlify)
- **GitHub Release**: Triggers `deploy-production.yml` (Deploys to Production Supabase and Netlify)

Required Secrets in GitHub:
- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_DB_PASSWORD`
- `SUPABASE_PROJECT_ID` (Different for Staging/Production)
- `NETLIFY_AUTH_TOKEN`
- `NETLIFY_SITE_ID_STAGING`
- `NETLIFY_SITE_ID_PRODUCTION`

**State Management**:
- React Context API for global state (Auth, SavedFolders, SavedRegulations)
- TanStack React Query for server state management
- Custom WebSocket manager for real-time chat streaming

**Authentication**: Supabase Auth with email/password, automatic profile creation in `profiles` table

### Key Directories

- `src/pages/` - Main application pages (ChatPage, RegulationDetailsPage, AgentsPage, etc.)
- `src/components/` - Reusable components and shadcn/ui components in `ui/` subdirectory
- `src/contexts/` - React Context providers (AuthContext, SavedFoldersContext, SavedRegulationsContext)
- `src/lib/` - Core utilities:
  - `api.ts` - API client with WebSocket manager for chat streaming
  - `supabase.ts` - Supabase client configuration
- `src/types/` - TypeScript type definitions
- `src/utils/` - Utility functions:
  - `documentFormatter.ts` - Formats legal documents by source type (Michigan Compiled Laws, Administrative Rules, etc.)
  - `versionControl.ts` - Version tracking for system prompts and Q&A tests
- `src/hooks/` - Custom React hooks

### Backend Integration

**Primary API**: `https://mackinac-backend-production.up.railway.app` (REST API)
- Sources management
- System agents and commentary agents
- Prompt templates and Q&A questions

**WebSocket API**: `wss://mackinac-research-api-production.up.railway.app/ws/chat` (Real-time chat)
- Streaming chat responses
- Keep-alive ping every 30 seconds
- Automatic reconnection on disconnect

**Supabase Backend**:
- Authentication (email/password)
- Database tables: `profiles`, `regulations`, `sources`, `agents`, `saved_regulations`, `chat_history`, `chat_messages`
- Storage: `avatars` bucket for user avatars
- Row Level Security (RLS) enabled on all tables

### Database Schema

**Key Tables**:
- `profiles` - User profiles with role and avatar_url
- `regulations` - Michigan state regulations
- `sources` - Data sources for regulations
- `agents` - AI agents for regulatory domains
- `saved_regulations` - User bookmarks
- `chat_history` - Chat session history
- `chat_messages` - Individual messages

### Component Patterns

**Protected Routes**: Use `ProtectedRoute` component with `requiredRole` prop to restrict access (Admin role for agent management)

**Document Formatting**: Use `formatDocumentBySource()` from `documentFormatter.ts` to format legal documents from different sources (Michigan Compiled Laws, Administrative Rules, etc.) into consistent markdown

**Chat Implementation**:
- WebSocket streaming with `WebSocketManager` class in `lib/api.ts`
- Message types: 'metadata', 'content', 'sources', 'done', 'error'
- Automatic parsing of references and legal sections in chat responses

**Version Control**: Use `versionControl.ts` utilities to track system prompt versions and Q&A test results with version metadata

### UI Components

Built with shadcn/ui (Radix UI + Tailwind CSS). Custom components include:
- `Sidebar` - Navigation with user profile
- `ContentParser` - Renders formatted legal content
- `SaveToFolderDialog` - Save regulations to folders
- `VersionControl` - Manage prompt template versions
- `RegulationTabs` - Tabbed regulation details view

### Environment Variables

Required in `.env`:
```
VITE_SUPABASE_URL=https://jcfjsvbdugtabrvrbvgk.supabase.co
VITE_SUPABASE_ANON_KEY=<your_key>
VITE_API_BASE_URL=https://mackinac-backend-production.up.railway.app
```

### Path Aliases

Uses `@/` alias for `src/` directory (configured in vite.config.ts)

### Authentication Flow

1. User authenticates via Supabase Auth
2. AuthContext checks session and redirects unauthenticated users to `/login`
3. Profile auto-created in `profiles` table on signup
4. User role determines access to admin features (Agents page)
5. Avatar stored in Supabase Storage `avatars` bucket

### Styling

- Tailwind CSS with custom configuration
- Dark mode support via `next-themes`
- Typography plugin for prose content
- Custom animations via `tailwindcss-animate`


## Code Writing Rules

- Always follow KISS and DRY practices. Watch out for bloat and complexity.
- Try to keep files less than 400 lines of code.
- Avoid over engineering and complexity. Always try to choose the simpler way to do things.
- Follow single responsibility principals.
- Don't worry about backward compatibility or fallbacks.
- Comments and file names should always be meaningful and ready for production. Words like "Simpler", "Faster", "Better" in file names or comments will not be appreciated.
- Avoid writing documentation files unless explicitly asked.
- When any changes are made to the mongoose schemas, I have to restart the server. If I'm stuck with an issue and it's getting frustrating, you my remind me that we made changes to some schemas, and I should restart my server.
- Avoid doing any demo or mock work unless explicitly asked.
- When writing git commit messages, make sure to write business-oriented messages, instead of technical stuff.
- Avoid using OOP programming or classes.
- Always put imports in the top of the file.
- Never update the package.json or requirements.txt files yourself.
- For loading animations, always use lucide loader2 icon with Tailwind CSS animation classes.
- Never say "you're absolutely right" or use the word "comprehensive". I'm sick of you using them.

## Code Review Rules

- When I ask you to review the current changes, do the following:
  - check for bugs
  - see if the changes conform to my rules and practices
  - tell me whether the code increases complexity or reduces it. obviously increasing technical complexity to reduce business complexity is a good trade-off.
  - if everything is good to go, write a git commit message
  - and suggest the name of the branch for creating a PR according to best practices.
