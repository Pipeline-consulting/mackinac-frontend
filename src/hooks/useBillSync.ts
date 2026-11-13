import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { listBillSyncRuns, startBillSync, type BillSyncRun } from "@/lib/api";
import { manualStatusLine } from "@/lib/billSyncFormat";

export function billSyncRunsKey(limit: number, trigger: string) {
  return ["bill-sync-runs", limit, trigger] as const;
}

export function useBillSyncRuns(options?: {
  limit?: number;
  trigger?: "manual" | "schedule";
}) {
  const queryClient = useQueryClient();
  const previous = useRef<Record<string, string>>({});
  const limit = options?.limit ?? 50;
  const trigger = options?.trigger;
  const query = useQuery({
    queryKey: billSyncRunsKey(limit, trigger ?? "all"),
    queryFn: () => listBillSyncRuns({ limit, trigger }),
    refetchInterval: (current) => {
      const runs = current.state.data ?? [];
      const active = runs.some(
        (run) => run.status === "queued" || run.status === "running"
      );
      return active ? 30000 : false;
    },
  });

  useEffect(() => {
    const runs = query.data ?? [];
    let finished = false;
    for (const run of runs) {
      const before = previous.current[run.run_id];
      if (before && before !== "complete" && run.status === "complete") {
        finished = true;
      }
    }
    previous.current = Object.fromEntries(
      runs.map((run) => [run.run_id, run.status])
    );
    if (finished) {
      queryClient.invalidateQueries({ queryKey: ["bills", "feed"] });
      queryClient.invalidateQueries({ queryKey: ["bills", "stats"] });
      // The filters' lists too: a sync can add a committee, sponsor or category.
      queryClient.invalidateQueries({ queryKey: ["bills", "committees"] });
      queryClient.invalidateQueries({ queryKey: ["bills", "sponsors"] });
      queryClient.invalidateQueries({ queryKey: ["bills", "impact-areas"] });
    }
  }, [query.data, queryClient]);

  return query;
}

export function useStartBillSync() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: startBillSync,
    onSuccess: (result) => {
      if (result.run.trigger === "manual") {
        queryClient.setQueryData<BillSyncRun[]>(
          billSyncRunsKey(1, "manual"),
          (current) => {
            const rest = (current ?? []).filter(
              (run) => run.run_id !== result.run.run_id
            );
            return [result.run, ...rest];
          }
        );
      }
      queryClient.invalidateQueries({ queryKey: ["bill-sync-runs"] });
    },
  });
}

export function isActiveRun(run: BillSyncRun | undefined): boolean {
  return run?.status === "queued" || run?.status === "running";
}

export function useBillSyncControls() {
  const runs = useBillSyncRuns({ limit: 1, trigger: "manual" });
  const start = useStartBillSync();
  const latest = runs.data?.[0];
  const [scheduledNotice, setScheduledNotice] = useState<string | null>(null);
  const [scheduledRunId, setScheduledRunId] = useState<string | null>(null);
  const checking = start.isPending || isActiveRun(latest);
  const manualLine = manualStatusLine(latest);
  const line = manualLine ?? scheduledNotice;
  const viewRunId = manualLine ? latest?.run_id : scheduledRunId;

  function onClick() {
    setScheduledNotice(null);
    start.mutate(undefined, {
      onSuccess: (result) => {
        const blocked =
          !result.started &&
          result.run.trigger !== "manual" &&
          isActiveRun(result.run);
        if (blocked) {
          setScheduledNotice("A scheduled sync is already running");
          setScheduledRunId(result.run.run_id);
          return;
        }
        setScheduledNotice(null);
        setScheduledRunId(null);
      },
    });
  }

  return {
    checking,
    line,
    viewRunId: viewRunId ?? null,
    onClick,
    error: start.error instanceof Error ? start.error.message : null,
  };
}
