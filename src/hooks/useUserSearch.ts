import { useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface UserSearchResult {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export function useUserSearch(excludeUserIds: string[] = []) {
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const { user } = useAuth();
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback(
    (query: string) => {
      if (debounceRef.current) clearTimeout(debounceRef.current);

      if (!query.trim()) {
        setResults([]);
        return;
      }

      debounceRef.current = setTimeout(async () => {
        setIsSearching(true);
        try {
          const excluded = [...excludeUserIds, user?.id].filter(Boolean) as string[];
          let q = supabase
            .from("profiles")
            .select("id, name, email, avatar_url")
            .or(`name.ilike.%${query}%,email.ilike.%${query}%`);
          if (excluded.length > 0) {
            q = q.not("id", "in", `(${excluded.join(",")})`);
          }
          const { data, error } = await q.limit(10);

          if (error) throw error;

          setResults(
            (data || []).map((row) => ({
              id: row.id,
              name: row.name || row.email || "Unknown",
              email: row.email || "",
              avatarUrl: row.avatar_url || null,
            }))
          );
        } catch (error) {
          console.error("Error searching users:", error);
          setResults([]);
        } finally {
          setIsSearching(false);
        }
      }, 300);
    },
    [excludeUserIds, user?.id]
  );

  return { results, isSearching, search };
}
