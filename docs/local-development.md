# Local development

Run the frontend and the API on this machine. Postgres, Auth, Storage, Studio, and edge functions stay in Docker. Mongo stays in Docker. The sample corpus is committed fixtures, not a production dump.

OpenAI and Pinecone stay remote. The loader will only write the indexes named `mackinac-local` and `mackinac-local-positions`. It will not write `test-index` or `mcpp-position`.

The scripts do not link a hosted Supabase project, do not `db push`, and do not read or write production Postgres or production Mongo. They abort unless the Supabase URL is `http://127.0.0.1` or `http://localhost`.

The same guide ships in both repos: `mackinac-frontend/docs/local-development.md` and `mackinac-backend/docs/local-development.md`. Keep the two copies the same.

## Checkout layout

Put the two repos side by side and keep these directory names:

```text
mackinac-frontend/
mackinac-backend/
```

The backend script looks for `../mackinac-frontend`. A different folder name makes it stop.

## What you need

- Docker Desktop
- Supabase CLI (tested with 2.90.0)
- Node.js and npm
- Python 3.11+ and Poetry
- `OPENAI_API_KEY` and `PINECONE_API_KEY` already in `mackinac-backend/.env`

Leave the existing `.env` files in place. The bootstrap writes gitignored overrides:

| File | Written by | What it does |
|---|---|---|
| `mackinac-frontend/.env.development.local` | frontend script | Vite uses this for `npm run dev`. Anon key and local API URL. |
| `mackinac-frontend/supabase/.env` | frontend script | Edge runtime env. Service-role key stays here. |
| `mackinac-backend/.env.local` | backend script | Overrides `.env` for the API and the fixture loader. |

## First run

Frontend first. It resets the local database.

```bash
cd mackinac-frontend
./scripts/bootstrap-local.sh
npm run dev
```

Then the backend, in another terminal:

```bash
cd mackinac-backend
./scripts/bootstrap-local.sh
poetry run uvicorn backend.api:app --host 127.0.0.1 --port 8000 --reload
```

Open http://127.0.0.1:8080 and sign in:

- Email: `dev@mackinac.org`
- Password: `LocalDev-mackinac-1`

That user has the `admin` and `bill_tracker` roles, and `setup_completed` is true. Studio is http://127.0.0.1:54323. Mailpit is http://127.0.0.1:54324.

## Where things listen

| Service | URL |
|---|---|
| Vite | http://127.0.0.1:8080 |
| Research API | http://127.0.0.1:8000 |
| Supabase API (Kong) | http://127.0.0.1:54331 |
| Studio | http://127.0.0.1:54323 |
| Mailpit | http://127.0.0.1:54324 |
| Postgres | 127.0.0.1:54322 |
| Mongo | mongodb://127.0.0.1:27017 |

The Supabase API is on **54331**, not 54321. 54321 is often already taken on a developer machine. The scripts read the URL from `supabase status`. Do not hardcode 54321.

## What the sample contains

Postgres (`mackinac-frontend/supabase/seed.sql`, plus `supabase/seed_dev.sql` after the user exists):

- HB 4001 and SB 12 in the 2025-2026 cycle, with status history, one bill document, a relevance score, an MCPP position, a fiscal analysis, and a pinned note.
- Project “Local sample project”, one project note, one idea, and one scheduled meeting.
- Topic-stance rows already come from the migrations. The full topic-map CSVs are not loaded.

Mongo (`mackinac-backend/local_fixtures/`):

- Combined MCL + Admin Code source `68c1939a77ac17aa078792a3` (the chat default). Only this source has `pinecone_index`, and that value is `mackinac-local`.
- Library sources use the ids the app already hardcodes: Compiled Laws `688a720bd2adcbdc6c76d1ee` and Admin Code `688a720cd2adcbdc6c76d1ef`.
- Separate sources for articles, Attorney General opinions, and fiscal analyses. Those omit `pinecone_index`.
- Two MCL sections (324.101 and 324.102), one Admin Code rule, one article, one AG opinion, and one fiscal analysis. The text is labeled as a local fixture.
- Active prompt template `Local dev` on `openai/gpt-5.4-mini`.
- Document-generation agent `697bec1ac376b7041fd474d3`.

Pinecone, in the account for `PINECONE_API_KEY`:

- `mackinac-local`: the six documents, plus the HB 4001 chunk in namespace `michigan-bills`.
- `mackinac-local-positions`: one position primer.

Embeddings are `text-embedding-3-large`, 3072 dimensions, cosine, serverless `aws` / `us-east-1`. Re-running the backend script upserts the same ids.

## What stays off

- The CrewAI tasks worker and the scrapers. Do not start them against this stack.
- Real email and transcription. `RESEND_API_KEY` and `GROQ_API_KEY` are blank. `send-otp` is still served; a 400 from a missing Resend key is expected. A 404 means the function is not loaded.
- URL archives reach the API only when `POST /projects/render-url` is up. The frontend bootstrap sets `MACKINAC_RESEARCH_API_URL` to `http://127.0.0.1:8000`.

`docker-compose.yml` in the backend repo is stale. Local Mongo is `docker-compose.local.yml`.

## Reset

Re-running `mackinac-frontend/scripts/bootstrap-local.sh` drops the local database, replays migrations, reloads `supabase/seed.sql`, and recreates the dev user. Mongo and Pinecone are unchanged.

Re-running `mackinac-backend/scripts/bootstrap-local.sh` upserts the fixtures again. It does not delete other local documents.

A bare `supabase db reset --local` does not recreate the dev user or `seed_dev.sql`. Use the frontend script.

## Migrations

New SQL still goes in `mackinac-frontend/supabase/migrations/` as `{timestamp}_{what_this_does}.sql`. Try it with `supabase db reset --local` from `mackinac-frontend`. That command talks only to the Docker database.

Do not `supabase link` this directory to the hosted project to test a migration. Do not mark `20250901000000` applied on the hosted project from here. The baseline is guarded, and the hosted database already has the later history. A person applies hosted migrations through the normal process.

The old hosted branches `staging` and `stagingv2` were created before this chain replayed. They stay failed until someone creates a new branch.
