import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ListChecks } from "lucide-react";
import { AskJackButton } from "@/components/ask-jack/AskJackButton";
import { Button } from "@/components/ui/button";
import {
  BillSyncStatusLine,
  CheckForNewBillsButton,
  RunsLink,
} from "@/components/feed/BillSyncControls";
import { useBillSyncControls } from "@/hooks/useBillSync";
import { DEFAULT_LEGISLATIVE_CYCLE, formatCycleLabel } from "@/data/bills";
import { useNewUI } from "@/hooks/useNewUI";

interface FeedHeaderProps {
  cycle: string;
  /** The bill search box: under the title, and in the redesign on narrow screens only. */
  search?: ReactNode;
}

export function FeedHeader({ cycle, search }: FeedHeaderProps) {
  const backfillLink =
    cycle === DEFAULT_LEGISLATIVE_CYCLE
      ? "/feed/backfill"
      : `/feed/backfill?cycle=${encodeURIComponent(cycle)}`;
  const sync = useBillSyncControls();
  const { enabled: newUI } = useNewUI();

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Bill Tracker</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Michigan Legislature · {formatCycleLabel(cycle)} session
          </p>
        </div>
        <div className={newUI ? "flex flex-wrap items-center gap-3" : "flex items-center gap-3"}>
          <AskJackButton />
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
          >
            <Link to={backfillLink}>
              <ListChecks className="h-3.5 w-3.5" />
              Backfill positions
            </Link>
          </Button>
          <CheckForNewBillsButton checking={sync.checking} onClick={sync.onClick} />
          <RunsLink />
          {!newUI && (
            <span className="text-xs font-medium px-3 py-1 rounded-full border bg-muted/50 uppercase tracking-wide">
              {formatCycleLabel(cycle)} Session
            </span>
          )}
        </div>
      </div>
      <BillSyncStatusLine line={sync.line} viewRunId={sync.viewRunId} />
      {sync.error ? (
        <p className="text-xs text-destructive">{sync.error}</p>
      ) : null}
      {search ? <div className={newUI ? "pt-2 w-full" : "pt-2 max-w-xl"}>{search}</div> : null}
    </div>
  );
}
