# Changelog

All notable changes to the Mackinaw Center frontend are documented in this file.

## v0.2.1 (2026-04-30)

### Highlights
- Recurring tasks: show runs history in the outcome section.
- Recurring tasks: allow setting recurring status via Projects chat.

### Technical details
- Full commit range: `v0.2.0..v0.2.1`
- Diff summary: 5 files changed, 473 insertions(+), 16 deletions(-)

### Commits
- 9d148e9 — set recurring status via projects chat
- 9614d48 — add runs history to the outcome section

---

## v0.2.0 (2026-04-27)

### Highlights
- Tasks: domain + UI + approvals; recurring scheduling.
- Chat: project-aware assistant; auto-apply; version history + restore; persisted chat history.
- Fix: approved task docs + resource links rendering.
- Ops: Docker updates; runtime env config support.

### Database migrations
- `supabase/migrations/20260413161000_create_tasks_domain_tables.sql`
- `supabase/migrations/20260422120000_recurring_tasks_scheduler.sql` (pg_cron recurring scheduler)

### Technical details
- Full commit range: `v0.1.0..v0.2.0`

### Commits
- b590f41 — persist chat history
- d2cef74 — (feat)-create tasks using chat assistant
- ecbf5ee — Merge pull request #65 from dbirmler/refactor/for-dockerfile
- 109b67d — changes for the dockerfile deployment
- cddef54 — feat(tasks): schedule recurring tasks via pg_cron and show next_run_at in UI
- 0c45456 — feat(chat): project-aware assistant with auto-apply edits, inline version history dropdown, and restore
- 78edbaf — fix(projects): render approved task documents and resource links correctly
- f9ab1c6 — wire Tasks tab to backend tasks API with live status and approval actions
- 8ba9b46 — add migration for tables related to tasks feature

---

## v0.1.0 (2026-04-15)

Initial frontend release from `main` after merging `staging`.

### Tag commit
- df97eb81 — v0.1.0 tag target

### Highlights
- Model dropdown moved into templates
- Model selection dropdown added

### Additional notable changes included around v0.1.0
- 32355a4 — Add PDF viewer with text highlighting support (#56)
- 4be16c4 — Add highlight support to document editor and streamline note creation UX (#57)
- c7501c7 — Add browser-like tabbed resource panel to project view (#62)
- 677ec0e — Simplify automations into a task runner with recurring scheduling (#63)
- 7697948 — Add iframe website rendering for archived URLs (#64)
- 3739629 — Add bill feed page for tracking Michigan legislature bills (#52)
