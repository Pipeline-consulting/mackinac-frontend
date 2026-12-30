import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { useNewUI } from "@/hooks/useNewUI";

export function CheckForNewBillsButton({
  checking,
  onClick,
}: {
  checking: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-8 text-xs"
      disabled={checking}
      onClick={onClick}
    >
      {checking ? "Checking bills…" : "Check for new bills"}
    </Button>
  );
}

export function RunsLink() {
  const { enabled: newUI } = useNewUI();
  return (
    <Button variant={newUI ? "outline" : "ghost"} size="sm" className="h-8 text-xs" asChild>
      <Link to="/feed/sync">Runs</Link>
    </Button>
  );
}

export function BillSyncStatusLine({
  line,
  viewRunId,
}: {
  line: string | null;
  viewRunId: string | null;
}) {
  if (!line) return null;
  const href = viewRunId ? `/feed/sync?run=${encodeURIComponent(viewRunId)}` : "/feed/sync";
  return (
    <p className="text-xs text-muted-foreground">
      {line}
      {" · "}
      <Link to={href} className="underline underline-offset-2 hover:text-foreground">
        View run
      </Link>
    </p>
  );
}
