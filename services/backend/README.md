Absolutely. Here’s a tailored README.md for Phase 1 of your Mackinac internal research tool project. It captures the purpose, architecture, tools, and dev instructions, all aligned with your current scope.

⸻


# Mackinac AI Research Tool – Phase 1

This project is an internal AI-powered research tool for the Mackinac Center for Public Policy. It helps researchers and policy analysts track, summarize, and interact with Michigan state laws, regulations, and fiscal analyses through a natural language interface.

---

## 🔍 Project Objective

Phase 1 delivers a complete vertical slice of functionality for 3 core data sources:

- **Michigan Compiled Laws**
- **Michigan Administrative Code**
- **Legislative Fiscal Analyses (House & Senate)**

Each source will be:
- Scraped and ingested (full historical data)
- Normalized and stored with metadata
- Vectorized for semantic search + chat
- Connected to source-specific AI agents
- Made accessible via a backend API supporting feed views and contextual chat

---

## ⚙️ Stack

| Layer            | Tech                           |
|------------------|--------------------------------|
| Scraping         | Python + Playwright            |
| Parsing Support  | Claude Sonnet 4 (via API)      |
| Embeddings       | OpenAI `text-embedding-3-small`|
| Storage          | Supabase                       |
| Backend API      | FastAPI                        |
| Chat Logic       | RAG (Retrieval-Augmented Generation) |
| Frontend         | Lovable (handled by client)    |

---

## 📁 Directory Structure

/scrapers/                  # Scrapers for each data source
└── mcl.py
└── admin_code.py
└── fiscal_analyses.py

/parsers/                   # Claude-assisted parsing logic
└── mcl_parser_claude.py

/vectorizer/                # Embedding + metadata storage
└── embed.py

/backend/                   # API logic for feed + chat endpoints
└── api.py
└── supabase_client.py

/prompts/                   # System prompts per source
└── mcl_summary.txt
└── admin_code_summary.txt

/scripts/                   # Utility scripts
└── generate_parser_from_html.py

/tests/                     # Unit tests and validations

.env.example                # Sample env file
requirements.txt            # Python dependencies
README.md

---

## 🚀 Setup Instructions

### 1. Install dependencies
```bash
pip install -r requirements.txt

2. Install Playwright & browsers

playwright install

3. Configure Environment

Copy .env.example to .env and fill in:
	•	SUPABASE_URL
	•	SUPABASE_KEY
	•	OPENAI_API_KEY
	•	ANTHROPIC_API_KEY

⸻

🧪 Development Phases

✅ Phase 1 Deliverables
	•	Scrapers for 3 core sources (with full historical ingestion)
	•	Claude-assisted parsing logic
	•	Embedding pipeline for semantic search
	•	Feed API for listing ingested data + summaries
	•	Chat API per source with RAG-style responses
	•	Supabase integration for vector and metadata storage

⸻

🧠 Prompt Design

Each source has its own system prompt used by Claude to:
	•	Summarize new content
	•	Interpret structure-specific parsing instructions

⸻

🛡️ Testing

Coming soon

---

## 📚 Operations docs

- [`Wiki/RECURRING_TASKS_CONFIG.md`](./Wiki/RECURRING_TASKS_CONFIG.md) — full setup, Vault + pg_cron wiring, rotation, and troubleshooting for the recurring tasks scheduler.
- [`backend/tasks/WORKER_SETUP.md`](./backend/tasks/WORKER_SETUP.md) — how to run the tasks worker service.