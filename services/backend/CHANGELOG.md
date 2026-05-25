# Changelog

All notable changes to the Mackinac Research API are documented in this file.

## v0.2.7 (2026-05-25)

### Highlights
- Improved document-task output reliability by enforcing user-requested length targets in CrewAI document generation flows.
- Added a two-agent write/analyze pipeline for document tasks with a final expansion fallback when output is below requested depth.
- Hardened document normalization fallback so valid writer markdown is preserved if analyzer JSON output is malformed.

### Technical details
- Full commit range: `v0.2.6..v0.2.7`
- File scope: `backend/tasks/executor.py`
- Diff summary: 1 file changed, 544 insertions(+), 6 deletions(-)
- Changes with commits:
  - `1588d36` - Fix CrewAI document task length to honor user-requested page count
  - `443e13a` - Merge pull request #20 from Pipeline-consulting/fix/task-output

---

## v0.2.6 (2026-05-21)

### Highlights
- Added a dedicated conversation sharing endpoint to mark owned conversations as shareable.
- Updated conversation retrieval to allow fallback shared reads by `conversation_id` when `is_shared=true`.
- Included share metadata (`is_shared`, `owner_user_id`) in conversation responses and added a Mongo index for shared lookup performance.

### Technical details
- Full commit range: `v0.2.5..v0.2.6`
- File scope: `backend/api.py`, `backend/models.py`
- Diff summary: 2 files changed, 68 insertions(+), 1 deletion(-)
- Changes with commits:
  - `21730e6` - Add backend conversation sharing endpoint and shared-read fallback.

---

## v0.2.5 (2026-05-21)

### Highlights
- Improved conversation history retrieval performance by adding targeted MongoDB indexes for user/source/document scoped list queries.
- Added cursor-based pagination to conversation history via `before_last_updated`, with `has_more` and `next_cursor` metadata in the response.
- Improved sidebar preview quality by selecting the first user-authored message as preview text, and added request-stage timing logs for observability.

### Technical details
- Full commit range: `main..staging`
- File scope: `backend/api.py`
- Diff summary: 1 file changed, 116 insertions(+), 18 deletions(-)
- Changes with commits:
  - `4ee135d` - Merge pull request #17 from Pipeline-consulting/improvement/chathistory-loading
  - `1dc0090` - Optimize conversation list endpoint with pagination, indexes, timing logs, and first-user-message preview projection

### Tag commit
- `4ee135d` - Merge pull request #17 from Pipeline-consulting/improvement/chathistory-loading

---

## v0.2.4 (2026-05-16)

### Highlights
- Added web-search support in the projects assistant response flow and tightened reference URL handling.
- Applied template-driven document/task output generation across projects assistant and task execution paths.
- Fixed uploaded-file reference links (404 issue) and improved citation fidelity for generated outputs.

### Technical details
- Full commit range: `main..staging`
- File scope: 12 files — `CHANGELOG.md`, `backend/api.py`, `backend/assistant/models.py`, `backend/assistant/router.py`, `backend/assistant/service.py`, `backend/document_generator.py`, `backend/signatures.py`, `backend/tasks/executor.py`, `backend/tasks/models.py`, `backend/tasks/repository.py`, `backend/tasks/router.py`, `backend/upload_processing.py`
- Diff summary: 12 files changed, 861 insertions(+), 51 deletions(-)
- Changes with commits:
  - `f2cd848` - Merge pull request #16 from Pipeline-consulting/fix/invalid-urls
  - `86dd2cc` - fix invalid urls in ref in projects
  - `69c5cdb` - Merge pull request #15 from Pipeline-consulting/feat/add-websearch-in-projects-assistant
  - `2c95a14` - update model and method generating a response
  - `63f0cac` - Merge pull request #12 from Pipeline-consulting/feat/projects-chat-template
  - `2a0aa07` - apply template to tasks output
  - `b93e9d3` - Merge branch 'main' into staging
  - `f9520f0` - Merge pull request #13 from Pipeline-consulting/fix/file-uploads-404
  - `f2ad289` - docs: add v0.2.3 release notes to CHANGELOG
  - `a066449` - fix file uploads ref 404
  - `ffd6fd5` - join document generation template with projects assistant and tasks
  - `defe7ca` - update changelog
  - `e77dc13` - Merge pull request #11 from Pipeline-consulting/enhancment/citations-source-ref
  - `a85e656` - feat(document-generator): include reference URLs in source context

### Tag commit
- `f2cd848` - Merge pull request #16 from Pipeline-consulting/fix/invalid-urls

---

## v0.2.2 (2026-05-08)

### Highlights
- Users can now archive any URL: a new “save this page” endpoint captures the article and saves both the page and a clean text copy for later use.
- Better results on news sites and paywalled articles — the system uses a smart fallback to recover the full article when the publisher only shows a short teaser.
- The archiver now visits pages the way a real browser does, so fewer sites block or truncate it, and pages load faster and more reliably.
- Cleaner, more trustworthy answers in chat: every claim is properly cited, links are kept exactly as found (no broken or rewritten URLs), and an outside reference is always included when web results are used.
- Mackinac document responses now include the article’s HTML and media list, so the frontend can show images and rich content.
- PDFs, spreadsheets, and other downloadable links are no longer stripped from search results — users get the full set of references back.
- Production deployment fixes so the page-archiving feature runs cleanly inside our Docker container.

### Technical details
- Full commit range: `v0.2.1..026d1a5`
- File scope: 10 files — new `backend/rendering/` module (`router.py`, `service.py`, `archive_renderer.py`, `jina_fallback.py`, `models.py`, `__init__.py`), `backend/api.py`, `backend/signatures.py`, `Dockerfile`, `.gitignore`
- Diff summary: 10 files changed, 1010 insertions, 18 deletions
- Changes with commits:
  - `d257731` - fix: enforce complete references and preserve web search URLs
  - `79c5dce` - add html content and media in the response payload
  - `ed9f7cc` - Merge pull request #18 from pipeline-app/fix/broken-ref-links
  - `ccf395f` - Merge pull request #19 from pipeline-app/fix/html-content-for-mackinac-website
  - `49f9b8c` - add url rendering in the backend
  - `259efa1` - update docker to include playwright
  - `a19d178` - fix: avoid playwright --with-deps on Debian trixie
  - `ffb7513` - fix: install playwright chromium under PLAYWRIGHT_BROWSERS_PATH
  - `4c29a25` - fix: use domcontentloaded for ad-heavy publisher pages
  - `4e3647d` - feat: realistic Chrome headers + opt-in Googlebot persona for renderer
  - `18305a7` - feat(rendering): Jina Reader fallback for paywall-truncated articles
  - `5f6a39d` - try using proxy
  - `c32ac44` - chore: commit webshare proxy list
  - `6cdaed4` - Remove Webshare proxy file support
  - `052f6f0` - Merge pull request #1 from Pipeline-consulting/feat/url-archiving
  - `8a25c00` - Merge pull request #2 from Pipeline-consulting/feat/url-archiving
  - `468a90c` - Merge pull request #3 from Pipeline-consulting/feat/url-archiving
  - `e50c7a8` - Merge pull request #4 from Pipeline-consulting/feat/url-archiving
  - `a78364e` - Merge pull request #5 from Pipeline-consulting/feat/url-archiving
  - `cd19382` - Merge pull request #6 from Pipeline-consulting/feat/url-archiving
  - `56b6b3f` - Merge pull request #7 from Pipeline-consulting/feat/url-archiving
  - `a6de8b3` - Merge pull request #8 from Pipeline-consulting/feat/url-archiving
  - `026d1a5` - Merge pull request #9 from Pipeline-consulting/feat/url-archiving

### Tag commit

- `026d1a5` - Merge pull request #9 from Pipeline-consulting/feat/url-archiving
## v0.2.3 (2026-05-14)

### Highlights
- Fixed broken links for user-uploaded files in chat answers. Uploaded PDFs, Word documents, and images now use real signed reference links instead of links that can lead to 404 pages.
- Older chats now refresh uploaded-file links when needed, so references continue working even after a signed link expires.
- The assistant is now instructed to only cite uploaded files using the exact reference link provided by the system. If no link is available, it cites the file by name instead of inventing a URL.

### Technical details
- Full commit range: `v0.2.2..a066449`
- File scope: `backend/api.py`, `backend/signatures.py`, `backend/upload_processing.py`
- Diff summary: 3 files changed, 264 insertions, 12 deletions
- Uploaded chat files are now persisted to Supabase Storage under the `chat-uploads` bucket, with signed reference URLs attached to file context.
- Added helpers for upload persistence and signed URL refresh in `backend/upload_processing.py`.
- `simple_chat_stream` now creates `conversation_id` earlier so uploaded files can be stored per conversation.
- Added upload-specific URL rules to `SimpleChatResponse` so generated answers do not fabricate uploaded-file links.
- Changes with commits:
  - `a066449` - fix file uploads ref 404

### Tag commit
- `a066449` - fix file uploads ref 404

---

## v0.2.1 (2026-04-30)

### Highlights
- Assistant: support recurring task proposals via `propose_task` (`is_recurring` + `recurrence`).

### Technical details
- Full commit range: `v0.2.0..v0.2.1`
- File scope: `backend/assistant/models.py`, `backend/assistant/service.py`
- Diff summary: 2 files changed, 51 insertions(+)
- Changes with commits:
  - `049f551` - assistant: support recurring task proposals via propose_task

---

## v0.2.0 (2026-04-30)

### Highlights
- Added the Project-Aware Chat Assistant with project-scoped chat workflows.
- Added Jr Researcher task orchestration with recurring scheduling and worker execution support.
- Added task CRUD and due-task execution flows for internal automation pipelines.
- Added worker runtime/deployment docs and backend tests for tasks routing/scheduling.

### Technical details
- Full commit range: `v0.1.2..v0.2.0`
- File scope: 21 files across assistant, tasks worker, API/models, docs, Docker, and tests
- Diff summary: 21 files changed, 3001 insertions, 1 deletion
- Changes with commits:
  - `1f5810f` - implement MAK-40 and MAK-48
  - `7f2a147` - change the db to use supabase
  - `e02e107` - initial worker with web/internal resource search tools
  - `e0f5454` - fine tune web search along with output for task type document
  - `611fef5` - add PUT/DELETE endpoints for task update and delete
  - `d790bdf` - add project-aware chat endpoint with auto-applied document edits and version history
  - `49068ec` - auto-fire recurring tasks via pg_cron + /internal/tasks/due/run
  - `936b240` - create tasks using chat assistant
  - `001886f` - Merge pull request #13 from pipeline-app/feat/jr-researcher

### Tag commit
- `001886f` - Merge pull request #13 from pipeline-app/feat/jr-researcher

---

## v0.1.2 (2026-04-27)

### Highlights
- Web-search context handling was fixed and stabilized for chat/retrieval flows.
- Prompt reference behavior was updated before the final context fix merge.

### Technical details
- Full commit range: `v0.1.1..v0.1.2`
- File scope: `backend/api.py`, `backend/signatures.py`
- Diff summary: 2 files changed, 77 insertions, 34 deletions
- Changes with commits:
  - `b3d64dd` - update prompt to include references
  - `ad4a843` - fix web-search context behavior
  - `44ec46d` - Merge pull request #15 from pipeline-app/update/promptt-to-show-ref
  - `1a80183` - Merge pull request #16 from pipeline-app/fix/web-search-context

### Tag commit
- `1a80183` - Merge pull request #16 from pipeline-app/fix/web-search-context

---

## v0.1.1 (2026-04-20)

### Highlights
- Added reasoning-model support to search behavior.
- Removed Michigan-only query enrichment path.
- Updated model-selection defaults to support the new reasoning flow.

### Technical details
- Full commit range: `v0.1.0..v0.1.1`
- File scope: `backend/api.py`, `backend/model_selection.py`
- Diff summary: 2 files changed, 45 insertions, 61 deletions
- Changes with commits:
  - `c905cf8` - testing different models for the search + reasoning
  - `94c2712` - remove query enriching for michigan only and add reasoning model
  - `b570dfb` - update default models list
  - `d6a91e1` - Merge pull request #14 from pipeline-app/feat/add-reasoning

### Tag commit
- `d6a91e1` - Merge pull request #14 from pipeline-app/feat/add-reasoning

---

## v0.1.0 (2026-04-15)

Initial backend release from `main` after merging `staging`.

### Highlights
- Added Groq model integration and RAG improvements.
- Added DOCX upload-processing fallback when OpenAI path fails.
- Reorganized notebooks into `backend/notebooks` and added indexing/query utility scripts.
- Added mongo sync/scraper updates and Docker support for scrapers/sync scripts.
- Added streaming/model-selection test coverage for core chat paths.

### Technical details
- Full commit range: `8c64c42..v0.1.0`
- File scope: 35 files across API, search, vector store, upload processing, scrapers, notebooks, tests, and Dockerfiles
- Diff summary: 35 files changed, 21583 insertions, 5865 deletions
- Changes with commits:
  - `a296b53` - integrate groq models along with rag improvements
  - `35b3b92` - convert openai call using dspy
  - `1f0f305` - add a fallback to process docx without openai incase any issue
  - `de7e83e` - ignore context in next query which is already fetched
  - `d8e1526` - save scrapped docs directly into mongo to save data in case of crash
  - `bd18f99` - add a script for pushing complete source to pinecone
  - `962a068` - add sync script for mongo and pinecone
  - `108a340` - update mcl scrapper, add mongo, dockerfiles
  - `f4f88ea` - Merge pull request #6 from pipeline-app/update/model-dropdown-to-templates
  - `3407f56` - Merge pull request #7 from pipeline-app/update/rag-performance
  - `7424d8d` - Merge pull request #5 from pipeline-app/refactor/notebooks
  - `d0de85b` - Merge pull request #12 from pipeline-app/feat/sync-script
  - `63ba31a` - Merge pull request #9 from pipeline-app/staging

### Tag commit
- `63ba31a` - Merge pull request #9 from pipeline-app/staging
