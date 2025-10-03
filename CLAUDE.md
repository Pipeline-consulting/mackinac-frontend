# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a React + TypeScript application for the Mackinaw Center - a regulatory compliance platform for tracking Michigan state regulations with AI-powered assistance. The application uses Supabase for authentication and data storage.

## Tech Stack

- **Frontend Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **UI Components**: shadcn/ui (Radix UI primitives)
- **Styling**: Tailwind CSS
- **Routing**: React Router v6
- **State Management**: React Context API (Auth, SavedFolders, SavedRegulations)
- **HTTP Client**: TanStack Query (React Query)
- **Form Handling**: React Hook Form with Zod validation
- **Backend**: Supabase (Auth + PostgreSQL)

## Development Commands

```bash
# Install dependencies
npm install

# Start development server (runs on port 8080)
npm run dev

# Build for production
npm run build

# Build for development
npm run build:dev

# Run linter
npm run lint

# Preview production build
npm run preview
```

## Environment Setup

Required environment variables in `.env`:
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

## Project Architecture

### Key Routes
- `/` - Home page (requires auth)
- `/login` - Authentication page
- `/chat` - Chat interface
- `/sources` - Source management
- `/agents` - Agent management
- `/history` - Chat history
- `/regulation/:id` - Regulation details
- `/settings` - Application settings

### Authentication Flow
The app uses Supabase Authentication with email/password. The `AuthContext` manages:
- Session persistence and auto-refresh
- Profile data fetching from `profiles` table
- Route protection (all routes except `/login` require auth)
- Auth state changes trigger navigation

### Database Schema
All tables have Row Level Security (RLS) enabled:
- `profiles` - User profiles extending auth.users
- `regulations` - Michigan state regulations
- `sources` - Data sources for regulations
- `agents` - AI agents for different regulatory domains
- `saved_regulations` - User bookmarks
- `chat_history` - Chat session history
- `chat_messages` - Individual chat messages

### Component Pattern
The project uses shadcn/ui components which are customizable, accessible components built on Radix UI. Components are imported from `@/components/ui/`.

### State Management
- **AuthContext**: Global authentication state and user session management
- **SavedFoldersContext**: User's folder organization
- **SavedRegulationsContext**: User's saved regulations
- **Server State**: Managed with TanStack Query for data fetching and caching

### TypeScript Configuration
- Path alias: `@/*` maps to `./src/*`
- Relaxed type checking: `noImplicitAny: false` and `strictNullChecks: false`
- Separate configs for app and node environments

## Important Notes

1. The project is integrated with Lovable.dev (project ID: 60c332ab-ea43-4a5c-9e96-677a6b30fa97)
2. Development server uses IPv6 (`::`) on port 8080
3. ESLint is configured to ignore unused variables (`@typescript-eslint/no-unused-vars: "off"`)
4. All Supabase operations should handle errors gracefully as profile fetching is optional