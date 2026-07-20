-- Rough draft migration for bulk chat history deletion (soft delete).
-- NOT YET APPLIED. Review before running via `supabase db push` or the
-- Supabase dashboard. See mackinac-frontend/docs/superpowers/specs/
-- 2026-07-20-bulk-chat-history-deletion-design.md for full design context.
--
-- Open risk (see spec "Open risk" section): this table's RLS policy state
-- is not tracked in this repo (applied directly to prod, see
-- 20260515130000_conversation_sharing.sql). If the backend writes to this
-- table using a non-service-role key, an UPDATE policy scoped to
-- auth.uid() = user_id will also be needed for these soft-delete writes to
-- succeed. Verify against the live project before applying.

ALTER TABLE public.agent_conversations
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS deleted_reason text DEFAULT NULL;

COMMENT ON COLUMN public.agent_conversations.deleted_at IS
  'NULL = active/visible. Non-null = soft-deleted at this time. All reads of this table must filter WHERE deleted_at IS NULL.';

COMMENT ON COLUMN public.agent_conversations.deleted_reason IS
  'One of: manual, bulk_today, bulk_last_7_days, bulk_all. Set alongside deleted_at.';

-- Supports the bulk-delete query pattern: scoping by agent, excluding
-- already-deleted rows, and range-filtering by created_at for "today" /
-- "last 7 days" cutoffs.
CREATE INDEX IF NOT EXISTS idx_agent_conversations_active_by_agent
  ON public.agent_conversations (agent_id, user_id, created_at)
  WHERE deleted_at IS NULL;
