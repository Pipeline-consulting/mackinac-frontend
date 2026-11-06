import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { escapeIlike, keywordSearchFilter } from "@/lib/billSearch";
import {
  BILL_SUGGESTION_DEBOUNCE_MS,
  BILL_SUGGESTION_LIMIT,
  mergeSuggestions,
  planBillSuggestions,
  type BillSuggestion,
  type BillSuggestionTier,
} from "@/lib/billSuggestions";

// `description` is the title when a bill has none, as on the feed card.
const SUGGESTION_COLUMNS = "id, bill_type, bill_number, legislative_cycle, title, description";
// One array, so a box with nothing to suggest does not see a new list each render.
const NO_SUGGESTIONS: BillSuggestion[] = [];

interface SuggestionScope {
  /** The session to search; null searches every session. */
  cycle: string | null;
  /** Only sessions before this one ("2025-2026"), e.g. for a prior bill. */
  priorTo?: string;
  /** Bills never suggested, e.g. the bill a prior bill is being linked to. */
  excludeBillIds: readonly string[];
}

function useDebouncedValue(value: string, delayMs: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

async function fetchTier(
  tier: BillSuggestionTier,
  scope: SuggestionScope,
  skipIds: readonly string[],
  limit: number,
  signal: AbortSignal
): Promise<BillSuggestion[]> {
  let query = supabase
    .from("bills")
    .select(SUGGESTION_COLUMNS)
    .limit(limit)
    .abortSignal(signal);
  if (scope.cycle) query = query.eq("legislative_cycle", scope.cycle);
  // Sessions are "2023-2024" strings, so text order is time order.
  if (scope.priorTo) query = query.lt("legislative_cycle", scope.priorTo);
  if (skipIds.length) query = query.not("id", "in", `(${skipIds.join(",")})`);

  if (tier.kind === "number") {
    if (tier.billType) query = query.eq("bill_type", tier.billType);
    query = tier.exact
      ? query.eq("bill_number", tier.pattern)
      : query.like("bill_number", tier.pattern);
    // Numbers in a tier have the same length, so text order is number order.
    query = query
      .order("bill_number", { ascending: true })
      .order("legislative_cycle", { ascending: false })
      .order("bill_type", { ascending: true });
  } else {
    if (tier.kind === "sponsor") {
      query = query
        .ilike("sponsor", `${tier.initial}%`)
        .ilike("sponsor", `% ${escapeIlike(tier.lastName)}`);
    } else if (tier.kind === "title") {
      for (const term of tier.terms) {
        query = query.ilike("title", `%${escapeIlike(term)}%`);
      }
    } else {
      query = query.or(keywordSearchFilter(tier.query));
    }
    query = query.order("last_action_at", { ascending: false, nullsFirst: false });
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as BillSuggestion[];
}

async function fetchBillSuggestions(
  tiers: readonly BillSuggestionTier[],
  scope: SuggestionScope,
  signal: AbortSignal
): Promise<BillSuggestion[]> {
  // Number tiers cannot overlap (each is one length of number), so they run
  // together. A word tier runs after them, without the bills already found.
  const numberTiers = tiers.filter((tier) => tier.kind === "number");
  const found: BillSuggestion[][] = await Promise.all(
    numberTiers.map((tier) =>
      fetchTier(tier, scope, scope.excludeBillIds, BILL_SUGGESTION_LIMIT, signal)
    )
  );
  for (const tier of tiers) {
    if (tier.kind === "number") continue;
    const merged = mergeSuggestions(found);
    if (merged.length >= BILL_SUGGESTION_LIMIT) break;
    const skipIds = [...scope.excludeBillIds, ...merged.map((bill) => bill.id)];
    found.push(
      await fetchTier(tier, scope, skipIds, BILL_SUGGESTION_LIMIT - merged.length, signal)
    );
  }
  return mergeSuggestions(found);
}

/**
 * Bills to suggest for what is typed in a bill search box (PIP-690), 300 ms
 * after typing stops. A newer query cancels the one in flight.
 */
export function useBillSuggestions(
  text: string,
  options: {
    cycle: string | null;
    priorTo?: string;
    excludeBillIds?: readonly string[];
  }
) {
  const query = useDebouncedValue(text.trim(), BILL_SUGGESTION_DEBOUNCE_MS);
  const tiers = useMemo(() => planBillSuggestions(query), [query]);
  const excludeBillIds = options.excludeBillIds ?? [];
  const enabled = tiers.length > 0;

  const result = useQuery({
    queryKey: [
      "bill-suggestions",
      query,
      options.cycle ?? "all",
      options.priorTo ?? "",
      excludeBillIds,
    ],
    queryFn: ({ signal }) =>
      fetchBillSuggestions(
        tiers,
        { cycle: options.cycle, priorTo: options.priorTo, excludeBillIds },
        signal
      ),
    enabled,
    staleTime: 30_000,
    retry: false,
  });

  return {
    suggestions: (enabled && result.data) || NO_SUGGESTIONS,
    /** Typing has not settled yet, or the settled query is loading. */
    isSearching: text.trim() !== query || (enabled && result.isFetching),
    isError: enabled && result.isError,
    /** Whether the text is something to suggest bills for (not empty or one letter). */
    canSuggest: planBillSuggestions(text).length > 0,
  };
}
