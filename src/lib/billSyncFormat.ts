import type { BillSyncRun } from "@/lib/api";

const RECENT_MS = 60 * 60 * 1000;

export function billLabel(item: {
  bill_type: string | null;
  bill_number: string | null;
  source_id: string | null;
}): string {
  const label = [item.bill_type, item.bill_number].filter(Boolean).join(" ");
  return label || item.source_id || "Bill";
}

export function billLabels(run: BillSyncRun): string {
  return run.found
    .map((item) => billLabel(item))
    .filter(Boolean)
    .join(", ");
}

export function whoLabel(run: BillSyncRun): string {
  if (!run.requested_by) return "Schedule";
  return run.requested_by_name || run.requested_by_email || "Staff";
}

export function kindLabel(run: BillSyncRun): string {
  return run.trigger === "manual" ? "On demand" : "Scheduled";
}

export function newLabel(run: BillSyncRun): string {
  if (run.status === "queued" || run.status === "running") {
    if (run.found.length > 0) return `${run.found.length} so far`;
    return "—";
  }
  if (!run.inserted) return "None new";
  return run.inserted === 1 ? "1 new" : `${run.inserted} new`;
}

export function alsoLabel(run: BillSyncRun): string {
  if (run.mode === "new_only") {
    const count = run.existing_changed;
    if (count === 1) return "1 changed, left for the next scheduled sync";
    return `${count} changed, left for the next scheduled sync`;
  }
  const count = run.updated;
  if (count === 1) return "1 updated";
  return `${count} updated`;
}

export function formatEastern(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatDuration(run: BillSyncRun): string {
  if (run.status === "queued") return "Queued";
  if (!run.started_at || !run.finished_at) return "Running";
  const seconds = Math.max(
    0,
    Math.round(
      (new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) /
        1000
    )
  );
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest}s`;
  return `${minutes}m ${rest.toString().padStart(2, "0")}s`;
}

function runningLine(run: BillSyncRun): string {
  const names = billLabels(run);
  const count = run.found.length;
  const phase = run.phase || "";
  if (phase === "scoring") return "Scoring new bills";
  if (phase === "scanning_resolutions") return "Scanning resolutions";
  if (phase === "resolutions_listed" || phase === "fetching_resolutions") {
    if (names) return `Scanning resolutions · ${count} new so far: ${names}`;
    return "Scanning resolutions";
  }
  if (phase === "bills_listed" || phase === "fetching_bills") {
    if (names) return `Scanning bills · ${count} new so far: ${names}`;
    return "Scanning bills";
  }
  if (phase === "scanning_bills") return "Scanning bills";
  if (names) return `Checking the 2025–2026 session · ${count} new so far: ${names}`;
  return "Checking the 2025–2026 session";
}

function completeLine(run: BillSyncRun): string {
  const saved =
    run.inserted === 1
      ? "1 new bill saved"
      : run.inserted
        ? `${run.inserted} new bills saved`
        : "No new bills";
  const names = billLabels(run);
  const left =
    run.existing_changed === 1
      ? "1 changed, left for the next scheduled sync"
      : `${run.existing_changed} changed, left for the next scheduled sync`;
  return [saved, names, left].filter(Boolean).join(" · ");
}

function withSession(line: string): string {
  if (line.includes("2025–2026") || line.includes("2025-2026")) return line;
  return `${line} · 2025–2026 session`;
}

/** Quiet line under the feed title. Scheduled runs do not produce one. */
export function manualStatusLine(
  run: BillSyncRun | undefined,
  now = Date.now()
): string | null {
  if (!run || run.trigger !== "manual") return null;
  if (run.status === "queued") return "Queued · checking the 2025–2026 session";
  if (run.status === "running") return withSession(runningLine(run));
  const finished = run.finished_at ? new Date(run.finished_at).getTime() : NaN;
  if (!Number.isFinite(finished) || now - finished > RECENT_MS) return null;
  if (run.status === "failed") {
    return withSession(run.error_summary || "The check failed");
  }
  if (run.status === "complete") return withSession(completeLine(run));
  return null;
}
