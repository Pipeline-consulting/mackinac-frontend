# AGENTS.md

Instructions for AI coding agents working in this repository.

## Project overview

Frontend for the Mackinac Center AI Researcher — a regulatory research and compliance platform for Michigan policy documents. Vite 5 + React 18 + TypeScript SPA (not Next.js). UI built with shadcn/ui and Tailwind CSS.

Three data backends:

| Backend | Role | Client location |
|---------|------|-----------------|
| **Railway REST API** (Mackinac-Research-API) | Chat, sources, agents, documents, tasks, project assistant | `src/lib/api.ts`, `tasksApi.ts`, `projectAssistantApi.ts` |
| **WebSocket** | Streaming chat (`/ws/chat`) | `WebSocketManager` in `src/lib/api.ts` |
| **Supabase** | Auth, Postgres (profiles, projects, ideas, AI notes), storage, edge functions | `src/lib/supabase.ts`, `src/integrations/supabase/` |

Pair with the backend repo's [AGENTS.md](../Mackinac-Research-API/AGENTS.md) when working across the stack.

## Setup and run

Start this project locally with Docker. Full steps, ports, sample data, and the safety rules are in [docs/local-development.md](docs/local-development.md). Do not point a local run at production Supabase, production Mongo, or a production Pinecone index.

The backend checkout must be a sibling directory named `mackinac-backend`. Run this repo first. `./scripts/bootstrap-local.sh` starts local Supabase in Docker (Postgres, Auth, Storage, Studio, and edge functions), writes gitignored `.env.development.local`, and resets the local database.

```bash
./scripts/bootstrap-local.sh
npm install
npm run dev          # http://127.0.0.1:8080
npm run build        # Production build → dist/
npm run build:dev    # Development-mode build
npm run lint         # ESLint
npm run preview      # Preview production build locally
```

Sign in at http://127.0.0.1:8080 as `dev@mackinac.org` / `LocalDev-mackinac-1`. Then, in `mackinac-backend`, run `./scripts/bootstrap-local.sh` and start the API on port 8000. That script starts local Mongo and loads the sample corpus.

`.env.example` is the hosted-project template. Never commit `.env`.

The compose files below run the SPA in a container. Local Supabase and Mongo come from the bootstrap scripts above.

Docker: see [README.Docker.md](README.Docker.md).

```bash
docker compose -f docker-compose.dev.yml up --build   # dev with hot reload
docker compose up --build                              # production
```

## Test

No automated test suite is configured (`package.json` has no `test` script). Run `npm run lint` before finishing changes.

## Project map

| Path | Purpose |
|------|---------|
| `src/pages/` | Route-level screens (`*Page.tsx`, default export) |
| `src/components/` | Feature UI; `ui/` is shadcn primitives (avoid casual edits) |
| `src/components/agents/` | Admin agent management UI |
| `src/components/chat/` | Chat bubbles, history, citations, input |
| `src/components/projects/` | Project tabs, TipTap editor, PDF/archive viewers, automations |
| `src/components/library-v2/` | MCL/MAC library browse and search |
| `src/components/feed/` | Legislative feed and document viewer |
| `src/components/ai-notes/` | Advancement workspace meeting notes |
| `src/layouts/` | `MainLayout`, `AINotesLayout` (React Router `<Outlet />`) |
| `src/contexts/` | Domain state providers (Auth, Projects, Workspace, etc.) |
| `src/hooks/` | Domain hooks and shared behavior (`useIdeas`, inactivity, voice) |
| `src/lib/` | API clients, env, Supabase init, Sentry, `cn` utility |
| `src/integrations/supabase/` | Typed Supabase re-export + generated `types.ts` |
| `src/types/` | Shared TypeScript types |
| `src/utils/` | Document formatting, chat markdown, PDF helpers |
| `supabase/` | Migrations and edge functions (OTP, email, roles, archive) |
| `public/` | Static assets; `env-config.js` for Docker runtime env injection |

## Architecture

### Routing

Route table lives in [src/App.tsx](src/App.tsx). Path alias `@/` → `src/`.

**Public:** `/login`, `/reset-password`, `/setup-account`, `/verify-otp`, `/expert-response`, `/privacy/mackinac-notes`

**MainLayout (authenticated):** `/` and `/chat`, `/library`, `/sources/:id`, `/agents` (Admin), `/projects`, `/projects/:projectId`, document editor and resource popout, `/history`, `/regulation/:id`, `/feedback` (Admin), `/settings`, `/ideas`, `/feed`, `/feed/backfill` and `/my-bills` (Admin or `bill_tracker`), `/archive/:archiveId`, `/ai-notes-management`, `/style`

**Standalone:** `/ai-notes`, `/ai-notes/:eventId`

### Auth and roles

- Supabase Auth session via [src/contexts/AuthContext.tsx](src/contexts/AuthContext.tsx) (`persistSession`, `autoRefreshToken`)
- Roles loaded from `profiles` + `user_roles` (lowercase in DB, e.g. `admin`)
- [src/components/ProtectedRoute.tsx](src/components/ProtectedRoute.tsx) gates Admin routes (`Agents`, `Feedback`) and Bill Tracker (`/feed`, `/feed/backfill` via `requireBillTracker`, `@mackinac.org` email)
- Inactivity logout: [src/hooks/useInactivityTimeout.ts](src/hooks/useInactivityTimeout.ts) + [src/components/InactivityMonitor.tsx](src/components/InactivityMonitor.tsx)
- OTP / password reset / invites via Supabase edge functions

### Workspaces

[WorkspaceContext](src/contexts/WorkspaceContext.tsx) splits **research** vs **advancement** (persisted in localStorage). Sidebar and routing behavior differ by workspace.

### Data fetching patterns

| Use case | Where to add code |
|----------|-------------------|
| Railway REST (chat, agents, sources) | Extend `src/lib/api.ts` or add a focused client in `src/lib/` |
| Project tasks / automations | `src/lib/tasksApi.ts` |
| In-project AI assistant | `src/lib/projectAssistantApi.ts` |
| Supabase tables (projects, ideas, profiles) | Context or TanStack Query hook |
| New server state in UI | Prefer TanStack Query over ad-hoc `useEffect` + `fetch` |

Railway clients pass `user_id` in body/query — no Bearer token on those requests, except the five `/bills/*` helpers in `src/lib/api.ts` (PIP-1126). Supabase edge functions use Bearer tokens from the Supabase session.

### Hosted Supabase deploys

A merge to `staging` runs [`.github/workflows/deploy-supabase-staging.yml`](.github/workflows/deploy-supabase-staging.yml). A merge to `main` runs [`.github/workflows/deploy-supabase-production.yml`](.github/workflows/deploy-supabase-production.yml). Each workflow links that environment's project, applies pending files in `supabase/migrations/`, then deploys every function in `supabase/functions/`. Staging uses `supabase db push --include-all`. Production does not. Production dry-runs `supabase db push` with no `--include-all` and stops, applying nothing, if that plan includes `20250901000000_local_baseline.sql` or any other local file older than the newest migration production has recorded. Forward migrations still apply. A change that stays outside `supabase/` and those workflow files skips the job. New SQL still goes in `supabase/migrations/` as `{timestamp}_{what_this_does}.sql`.

Staging project `cbhbaoloniafavgnqcqv`. Production project `jcfjsvbdugtabrvrbvgk` (`project_id` in `supabase/config.toml`). CI reads the ref from the GitHub Environment secret `SUPABASE_PROJECT_ID`. Leave `project_id` on the production ref. A function that exists only on the hosted project stays there; this deploy does not delete it.

### Environment variables

Read config through [src/lib/env.ts](src/lib/env.ts) (`window.env` first for Docker, then `import.meta.env`). Do not read `import.meta.env` directly in new code except where existing hooks already do (e.g. inactivity timeout).

| Variable | Purpose |
|----------|---------|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon key |
| `VITE_API_BASE_URL` | Railway REST API base URL |
| `VITE_WS_URL` | WebSocket base URL (path `/ws/chat` appended in code) |
| `VITE_CHAT_MODELS` | Available chat model list |
| `VITE_SENTRY_DSN` | Sentry DSN |
| `VITE_SENTRY_ENVIRONMENT` | Sentry environment tag |
| `VITE_SENTRY_RELEASE` | Sentry release tag |
| `VITE_INACTIVITY_TIMEOUT_MINUTES` | Auto logout after N minutes idle (default 60) |
| `VITE_INACTIVITY_WARNING_MINUTES` | Warning modal N minutes before logout (default 5) |

Build-time only (Sentry upload in `vite.config.ts`): `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`.

## Code style

- **Minimal diff** — only change what the task requires; no drive-by refactors.
- **Match existing code** — naming, imports, error handling, component patterns.
- **Formatting** — ESLint (flat config in `eslint.config.js`); no Prettier config.
- **Comments** — only for non-obvious business logic.
- **KISS / DRY** — prefer the simpler approach; avoid over-engineering.
- **File size** — aim for under ~400 lines; extract when a file grows unwieldy (several legacy files exceed this).
- **Imports** — always at the top of the file; use `@/` alias for `src/`.

File naming:

- Do not put Linear or entity ticket IDs in **file names** (`PIP-123`, `pip856`, `BT-11`, `MAK-14`).
- Migrations: `{timestamp}_{what_this_does}.sql` — e.g. `20260817000000_ai_position_suggestions.sql`.
- Code, tests, and scripts: a short description of the behavior — e.g. `useAiPositionSuggestion.ts`, not `usePip856PositionSuggestion.ts`.
- Ticket IDs are fine in commit messages, PR titles, comments, and Wiki docs.

Naming conventions:

- Pages: `FooPage.tsx`, `export default function FooPage()`
- Components: PascalCase, named exports (`export function Foo`)
- Hooks: `useFoo.ts` or `use-foo.ts`
- Contexts: `FooContext.tsx` + `useFoo()` hook that throws outside provider

UI patterns:

- Loading: Lucide `Loader2` with `animate-spin`
- User feedback: `sonner` `toast`
- Forms: react-hook-form + zod where forms are non-trivial; shadcn `Form` components
- Styling: Tailwind only; use `cn()` from `src/lib/utils.ts` for conditional classes

Canonical examples:

- Newer API client pattern: `src/lib/tasksApi.ts` (`handleJson`, typed records)
- Large domain context: `src/contexts/ProjectsContext.tsx`
- TanStack Query hook: `src/hooks/useIdeas.ts`
- Chat streaming: `src/lib/api.ts` (`WebSocketManager`, message types: `metadata`, `content`, `sources`, `done`, `error`)

## Boundaries

### Always

- Run `npm run lint` on touched files before finishing.
- Use `src/lib/env.ts` for new env reads.
- Use `@/` path alias for imports from `src/`.
- Render an AI answer's Markdown with the `table` override from `src/components/chat/markdownTables.tsx` (`CHAT_MARKDOWN_TABLES`, or `markdownTables(className)` made at module level). It adds the Excel/CSV download button, and the agent's prompt tells users that button is there (PIP-290).
- When asked to open a pull request, write the body so a reviewer understands it without reading the diff first. Include **Problem** (what was wrong, and who it affected), **Solution** (what changed and how it works, naming the main pieces), and **Test plan**. Do not walk through the whole system.

### Ask first

- Adding new npm dependencies.
- Supabase migrations or edge function changes.
- Changes to auth, role checks, or RLS-related logic.
- Creating git commits or pull requests (unless explicitly requested).

### Never

- Commit `.env`, secrets, or API keys.
- Hardcode backend URLs — use `VITE_API_BASE_URL` / `VITE_WS_URL`.
- Hand-edit `src/integrations/supabase/types.ts` (generated from Supabase schema).
- Update `package.json` unless the user explicitly asks.
- Force-push to `main`/`master`.
- Skip git hooks (`--no-verify`) unless explicitly requested.

## Releases

A merge to `main` that adds a `## vX.Y.Z` heading to [CHANGELOG.md](CHANGELOG.md) runs [`.github/workflows/release.yml`](.github/workflows/release.yml). That workflow tags `vX.Y.Z`, publishes a GitHub Release from that section, and posts the notes to Slack. Do not create the tag by hand. `package.json` is not the release version. A later edit under an existing heading does not cut another release.

## Deep docs

- [docs/local-development.md](docs/local-development.md) — local Docker stack, bootstrap scripts, and sample data
- [README.md](README.md) — setup and Supabase auth overview
- [README.Docker.md](README.Docker.md) — Docker env injection via `public/env-config.js`
- [STORAGE_SETUP.md](STORAGE_SETUP.md) — avatars bucket and RLS
- [CHANGELOG.md](CHANGELOG.md) — release notes
- [../Mackinac-Research-API/AGENTS.md](../Mackinac-Research-API/AGENTS.md) — backend API conventions

## Maintenance

Update this file in the same PR when project conventions change. Add a line here when an agent repeats the same mistake twice.
