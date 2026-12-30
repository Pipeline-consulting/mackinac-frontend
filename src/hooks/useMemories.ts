import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
// Untyped client: `user_memories` and `profiles.memory_enabled` are not in the
// generated types until they are regenerated after their migration.
import { supabase } from "@/lib/supabase";
import { isMissingTable } from "@/lib/supabaseErrors";

/** Short facts JACK remembers about the user across chats (PIP-1640). */
export interface Memory {
  id: string;
  content: string;
  tag: MemoryTag;
  source: "auto" | "explicit" | "manual";
  updated_at: string;
}

export const MEMORY_TAGS = ["topic", "preference", "bill", "project", "other"] as const;
export type MemoryTag = (typeof MEMORY_TAGS)[number];

export const MEMORY_TAG_LABELS: Record<MemoryTag, string> = {
  topic: "Topics",
  preference: "Preferences",
  bill: "Bills",
  project: "Projects",
  other: "Other",
};

export const MEMORY_CONTENT_MAX = 300;

/** Trim and collapse internal whitespace. Empty when there is nothing to save. */
export function normalizeMemory(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

const memoriesKey = (userId: string | undefined) => ["memories", userId ?? null] as const;
const enabledKey = (userId: string | undefined) => ["memory-enabled", userId ?? null] as const;

/** The user's saved facts, newest first. Empty while the migration has not run. */
export function useMemories(userId: string | undefined) {
  return useQuery({
    queryKey: memoriesKey(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<Memory[]> => {
      const { data, error } = await supabase
        .from("user_memories")
        .select("id, content, tag, source, updated_at")
        .eq("user_id", userId!)
        .order("updated_at", { ascending: false });
      if (error) {
        if (isMissingTable(error)) return [];
        throw error;
      }
      return (data ?? []) as Memory[];
    },
    staleTime: 30_000,
  });
}

/** The user's on/off switch. On when the column does not exist yet. */
export function useMemoryEnabled(userId: string | undefined) {
  return useQuery({
    queryKey: enabledKey(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("memory_enabled")
        .eq("id", userId!)
        .maybeSingle();
      if (error) {
        // 42703: column not added yet.
        if (error.code === "42703") return true;
        throw error;
      }
      return data?.memory_enabled !== false;
    },
    staleTime: 60_000,
  });
}

export function useSetMemoryEnabled(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      const { error } = await supabase
        .from("profiles")
        .update({ memory_enabled: enabled })
        .eq("id", userId!);
      if (error) throw error;
      return enabled;
    },
    onSuccess: (enabled) => {
      queryClient.setQueryData(enabledKey(userId), enabled);
      toast.success(enabled ? "Memory turned on" : "Memory turned off");
    },
    onError: () => toast.error("Could not change the memory setting"),
  });
}

function useInvalidateMemories(userId: string | undefined) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: memoriesKey(userId) });
}

export function useCreateMemory(userId: string | undefined) {
  const refresh = useInvalidateMemories(userId);
  return useMutation({
    mutationFn: async ({ content, tag }: { content: string; tag: MemoryTag }) => {
      const { error } = await supabase
        .from("user_memories")
        .insert({ user_id: userId!, content: normalizeMemory(content), tag, source: "manual" });
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: () => toast.error("Could not save that memory"),
  });
}

export function useUpdateMemory(userId: string | undefined) {
  const refresh = useInvalidateMemories(userId);
  return useMutation({
    mutationFn: async ({ id, content, tag }: { id: string; content: string; tag: MemoryTag }) => {
      const { error } = await supabase
        .from("user_memories")
        .update({
          content: normalizeMemory(content),
          tag,
          source: "manual",
          updated_at: new Date().toISOString(),
        })
        .eq("id", id)
        .eq("user_id", userId!);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: () => toast.error("Could not update that memory"),
  });
}

export function useDeleteMemory(userId: string | undefined) {
  const refresh = useInvalidateMemories(userId);
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("user_memories")
        .delete()
        .eq("id", id)
        .eq("user_id", userId!);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: () => toast.error("Could not delete that memory"),
  });
}

export function useClearMemories(userId: string | undefined) {
  const refresh = useInvalidateMemories(userId);
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("user_memories").delete().eq("user_id", userId!);
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      toast.success("All memories cleared");
    },
    onError: () => toast.error("Could not clear memories"),
  });
}
