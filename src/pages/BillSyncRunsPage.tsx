import { Fragment, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import {
  BillSyncStatusLine,
  CheckForNewBillsButton,
} from "@/components/feed/BillSyncControls";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useBillSyncControls, useBillSyncRuns } from "@/hooks/useBillSync";
import type { BillSyncRun } from "@/lib/api";
import {
  alsoLabel,
  billLabel,
  formatDuration,
  formatEastern,
  kindLabel,
  newLabel,
  whoLabel,
} from "@/lib/billSyncFormat";

function statusLabel(status: string): string {
  if (!status) return "—";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function RunExpansion({ run }: { run: BillSyncRun }) {
  if (run.found.length > 0) {
    return (
      <>
        <ul className="space-y-2">
          {run.found.map((item, index) => (
            <li key={item.source_id || `${billLabel(item)}-${index}`} className="text-sm">
              <span className="font-medium">{billLabel(item)}</span>
              {item.title ? (
                <span className="text-muted-foreground"> · {item.title}</span>
              ) : null}
              <span className="text-muted-foreground"> · {item.result}</span>
            </li>
          ))}
        </ul>
        {run.error_summary ? (
          <p className="mt-2 text-sm text-muted-foreground">{run.error_summary}</p>
        ) : null}
      </>
    );
  }

  return (
    <p className="text-sm text-muted-foreground">
      Scanned {run.list_rows.toLocaleString()} rows. {run.inserted} inserted,{" "}
      {run.updated} updated, {run.existing_changed} existing changed
      {run.errors ? `, ${run.errors} errors` : ""}.
      {run.error_summary ? ` ${run.error_summary}` : ""}
    </p>
  );
}

export default function BillSyncRunsPage() {
  const [searchParams] = useSearchParams();
  const requested = searchParams.get("run");
  const [openId, setOpenId] = useState<string | null>(requested);
  const sync = useBillSyncControls();
  const runs = useBillSyncRuns({ limit: 50, trigger: "manual" });

  useEffect(() => {
    if (requested) setOpenId(requested);
  }, [requested]);

  return (
    <div className="flex-1 overflow-auto">
      <div className="px-6 pt-6 pb-10 max-w-7xl mx-auto w-full space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Button variant="ghost" size="sm" className="h-8 px-2 text-xs" asChild>
              <Link to="/feed">
                <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                Bill Tracker
              </Link>
            </Button>
            <h1 className="text-2xl font-bold tracking-tight">Sync runs</h1>
            <p className="text-sm text-muted-foreground">
              2025–2026 session · on-demand checks
            </p>
          </div>
          <CheckForNewBillsButton checking={sync.checking} onClick={sync.onClick} />
        </div>

        <BillSyncStatusLine line={sync.line} viewRunId={sync.viewRunId} />
        {sync.error ? (
          <p className="text-xs text-destructive">{sync.error}</p>
        ) : null}

        {runs.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : runs.error ? (
          <p className="text-sm text-destructive">
            {runs.error instanceof Error
              ? runs.error.message
              : "Failed to load sync runs."}
          </p>
        ) : (runs.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No sync runs yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Duration</TableHead>
                <TableHead>New</TableHead>
                <TableHead>Also</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(runs.data ?? []).map((run) => {
                const open = openId === run.run_id;
                return (
                  <Fragment key={run.run_id}>
                    <TableRow
                      className="cursor-pointer"
                      onClick={() => setOpenId(open ? null : run.run_id)}
                      data-state={open ? "selected" : undefined}
                    >
                      <TableCell>{formatEastern(run.started_at)}</TableCell>
                      <TableCell>{whoLabel(run)}</TableCell>
                      <TableCell>{kindLabel(run)}</TableCell>
                      <TableCell>{statusLabel(run.status)}</TableCell>
                      <TableCell className="text-right">{formatDuration(run)}</TableCell>
                      <TableCell>{newLabel(run)}</TableCell>
                      <TableCell>{alsoLabel(run)}</TableCell>
                    </TableRow>
                    {open ? (
                      <TableRow>
                        <TableCell colSpan={7} className="bg-muted/30">
                          <RunExpansion run={run} />
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
