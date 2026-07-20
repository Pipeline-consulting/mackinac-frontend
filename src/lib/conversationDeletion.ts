import { supabase } from '@/integrations/supabase/client';

export type BulkDeleteReason = 'bulk_today' | 'bulk_last_7_days' | 'bulk_all';

export async function softDeleteConversationMetadata(
  userId: string,
  conversationId: string
): Promise<void> {
  const { error } = await supabase
    .from('agent_conversations')
    .update({ deleted_at: new Date().toISOString(), deleted_reason: 'manual' })
    .eq('user_id', userId)
    .eq('external_conversation_id', conversationId);

  if (error) throw error;
}

export async function softDeleteConversationsMetadataBulk(
  userId: string,
  options: { since?: string; reason: BulkDeleteReason }
): Promise<void> {
  let query = supabase
    .from('agent_conversations')
    .update({ deleted_at: new Date().toISOString(), deleted_reason: options.reason })
    .eq('user_id', userId)
    .eq('pinned', false);

  if (options.since) {
    query = query.gte('created_at', options.since);
  }

  const { error } = await query;
  if (error) throw error;
}
