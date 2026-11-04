import { useQueries, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  extractMcppPosition,
  formatBillNumber,
  normalizeDepartments,
  statusLabel,
  trimFeedCardTitle,
  type BillDepartment,
  type BillPriority,
  type BillStatusDb,
  type BillType,
  type DbBill,
  type McppPositionValue,
} from "@/data/bills";
import {
  billKey,
  buildTieBarPackages,
  unresolvedTieBarKeys,
  type TieBarBillRow,
  type TieBarPackage,
  type TieBarRef,
} from "@/lib/tieBars";

// PostgREST returns at most 1000 rows per request; a session has ~1,200
// bills with a tie-bar clause, so page through them.
const PAGE_SIZE = 1000;
const ID_LOOKUP_CHUNK = 150;

async function fetchTieBarRows(cycle: string): Promise<TieBarBillRow[]> {
  const rows: TieBarBillRow[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from("bills")
      .select("id, bill_type, bill_number, title")
      .eq("legislative_cycle", cycle)
      .ilike("title", "%TIE BAR WITH%")
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      rows.push({
        id: row.id,
        billType: row.bill_type,
        billNumber: row.bill_number,
        title: row.title,
      });
    }
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

/** Ids for bills that other titles name but whose own title has no clause. */
async function fetchIdsFor(cycle: string, refs: TieBarRef[]): Promise<Map<string, string>> {
  const byType = new Map<string, string[]>();
  for (const ref of refs) {
    const numbers = byType.get(ref.billType) ?? [];
    numbers.push(ref.billNumber);
    byType.set(ref.billType, numbers);
  }
  const chunks: { billType: string; numbers: string[] }[] = [];
  for (const [billType, numbers] of byType) {
    for (let i = 0; i < numbers.length; i += ID_LOOKUP_CHUNK) {
      chunks.push({ billType, numbers: numbers.slice(i, i + ID_LOOKUP_CHUNK) });
    }
  }
  // One round trip for all of them, not one per type and chunk.
  const results = await Promise.all(
    chunks.map(({ billType, numbers }) =>
      supabase
        .from("bills")
        .select("id, bill_type, bill_number")
        .eq("legislative_cycle", cycle)
        .eq("bill_type", billType)
        .in("bill_number", numbers)
    )
  );
  const ids = new Map<string, string>();
  for (const { data, error } of results) {
    if (error) throw error;
    for (const row of data ?? []) ids.set(billKey(row.bill_type, row.bill_number), row.id);
  }
  return ids;
}

async function fetchTieBarPackages(cycle: string): Promise<Map<string, TieBarPackage>> {
  const rows = await fetchTieBarRows(cycle);
  const knownIds = await fetchIdsFor(cycle, unresolvedTieBarKeys(rows));
  return buildTieBarPackages(rows, knownIds);
}

export interface TieBarPackages {
  /** The bill's package, or undefined (no package, or its session still loading). */
  packageFor: (billId: string) => TieBarPackage | undefined;
  /** A session is still loading: an undefined package may only be "not yet". */
  pending: boolean;
}

/**
 * Tie-barred packages for the given sessions. The feed renders as before
 * while they load rather than waiting on them.
 */
export function useTieBarPackages(cycles: string[]): TieBarPackages {
  const uniqueCycles = [...new Set(cycles.filter(Boolean))].sort();
  return useQueries({
    queries: uniqueCycles.map((cycle) => ({
      queryKey: ["bills", "tie-bars", cycle],
      queryFn: () => fetchTieBarPackages(cycle),
      staleTime: 10 * 60_000,
      retry: 1,
    })),
    combine: combinePackageLookups,
  });
}

function combinePackageLookups(
  results: { data?: Map<string, TieBarPackage>; isPending: boolean }[]
): TieBarPackages {
  const maps = results.map((result) => result.data);
  return {
    packageFor: (billId) => {
      for (const map of maps) {
        const pkg = map?.get(billId);
        if (pkg) return pkg;
      }
      return undefined;
    },
    pending: results.some((result) => result.isPending),
  };
}

export interface TieBarMemberState {
  id: string;
  billNumber: string;
  shortTitle: string;
  status: BillStatusDb | null;
  statusLabel: string;
  position: McppPositionValue | null;
  priority: BillPriority | null;
  departments: BillDepartment[];
}

/**
 * The row the select below returns. The generated types cannot read an
 * embedded select string, so the embed's shape (`mcpp_positions(position,
 * priority, department)`, one row or none) comes from DbBill instead.
 */
type MemberRow = Pick<DbBill, "id" | "bill_type" | "bill_number" | "title" | "status" | "mcpp_positions">;

/** Current status, position, priority and department of package bills, by id. */
export function useTieBarMemberStates(ids: string[], enabled = true) {
  const sortedIds = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["bills", "tie-bar-members", sortedIds],
    enabled: enabled && sortedIds.length > 0,
    // Saves invalidate this, so the Package row can reuse it while moving
    // through the package. The apply dialog does not rely on it: it always
    // refetches when it opens.
    staleTime: 30_000,
    queryFn: async (): Promise<Map<string, TieBarMemberState>> => {
      const { data, error } = await supabase
        .from("bills")
        .select("id, bill_type, bill_number, title, status, mcpp_positions(position, priority, department)")
        .in("id", sortedIds);
      if (error) throw error;
      const states = new Map<string, TieBarMemberState>();
      for (const row of (data ?? []) as unknown as MemberRow[]) {
        const mcpp = extractMcppPosition(row.mcpp_positions);
        states.set(row.id, {
          id: row.id,
          billNumber: formatBillNumber(row.bill_type as BillType, row.bill_number),
          shortTitle: trimFeedCardTitle(row.title ?? ""),
          status: row.status,
          statusLabel: statusLabel(row.status),
          position: mcpp?.position ?? null,
          priority: mcpp?.priority ?? null,
          departments: normalizeDepartments(mcpp?.department),
        });
      }
      return states;
    },
  });
}
