import { useState } from "react";
import { Link2, Loader2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { BillSearchBar } from "@/components/feed/BillSearchBar";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentBill } from "@/utils/nonCurrent";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  billDisplayTitle,
  formatBillNumber,
  formatCycleLabel,
  trimFeedCardTitle,
} from "@/data/bills";
import {
  ALREADY_LINKED,
  useLinkPriorBill,
  usePriorBillLinks,
  useUnlinkPriorBill,
} from "@/hooks/useCrossCycleLinks";
import type { BillSuggestion } from "@/lib/billSuggestions";

interface PriorBillLinksProps {
  billId: string;
  /** "HB 4001", for the dialog and messages. */
  billLabel: string;
  /** The bill's session; a prior bill comes from an earlier one. */
  cycle: string;
  /** Opens a linked bill in the same sheet. */
  onOpenBill?: (billId: string) => void;
}

function billKey(bill: BillSuggestion) {
  return `${formatBillNumber(bill.bill_type, bill.bill_number)} (${formatCycleLabel(bill.legislative_cycle)})`;
}

/**
 * The bill's earlier-session versions, and "Link prior bill", which picks one
 * with the Bill Tracker search box (PIP-690). The full cross-cycle history
 * panel is BT-12 (PIP-688).
 */
export function PriorBillLinks({ billId, billLabel, cycle, onOpenBill }: PriorBillLinksProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [query, setQuery] = useState("");
  // The link just removed, offered back here: a toast's button cannot be
  // clicked while the bill's slide-over is open.
  const [removed, setRemoved] = useState<BillSuggestion | null>(null);
  const { data: links = [], isLoading } = usePriorBillLinks(billId);
  const link = useLinkPriorBill(billId);
  const unlink = useUnlinkPriorBill(billId);

  const openDialog = (open: boolean) => {
    setDialogOpen(open);
    if (!open) setQuery("");
  };

  const handlePick = (prior: BillSuggestion) => {
    if (link.isPending) return; // one link at a time; the dialog closes when it saves
    link.mutate(prior.id, {
      onSuccess: () => {
        toast.success(`Linked ${billKey(prior)} as a prior bill`);
        setRemoved(null);
        openDialog(false);
      },
      onError: (error) =>
        toast.error(error.message === ALREADY_LINKED ? ALREADY_LINKED : "Could not link the bill"),
    });
  };

  const handleUnlink = (linkId: string, prior: BillSuggestion) => {
    unlink.mutate(linkId, {
      onSuccess: () => setRemoved(prior),
      onError: () => toast.error("Could not remove the link"),
    });
  };

  const handleUndo = () => {
    if (!removed || link.isPending) return;
    link.mutate(removed.id, {
      onSuccess: () => setRemoved(null),
      onError: () => toast.error("Could not restore the link"),
    });
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Prior sessions
        </h4>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-xs"
          onClick={() => openDialog(true)}
        >
          <Plus className="h-3.5 w-3.5" />
          Link prior bill
        </Button>
      </div>

      {isLoading ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : links.length === 0 ? (
        <p className="text-xs text-muted-foreground">No prior bill linked.</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {links.map(({ id, prior }) => {
            const pastSession = nonCurrentBill(prior.legislative_cycle);
            return (
            <li key={id} className="flex items-center gap-2 px-2.5 py-1.5 text-xs">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              {onOpenBill ? (
                <button
                  type="button"
                  onClick={() => onOpenBill(prior.id)}
                  className="shrink-0 font-semibold text-shakespeare-600 hover:underline"
                >
                  {formatBillNumber(prior.bill_type, prior.bill_number)}
                </button>
              ) : (
                <span className="shrink-0 font-semibold">
                  {formatBillNumber(prior.bill_type, prior.bill_number)}
                </span>
              )}
              {pastSession ? (
                <NonCurrentBadge marker={pastSession} className="self-center" />
              ) : (
                <span className="shrink-0 text-muted-foreground">
                  {formatCycleLabel(prior.legislative_cycle)}
                </span>
              )}
              <span
                className="min-w-0 flex-1 truncate text-muted-foreground"
                title={billDisplayTitle(prior.title, prior.description) || undefined}
              >
                {trimFeedCardTitle(billDisplayTitle(prior.title, prior.description))}
              </span>
              <button
                type="button"
                onClick={() => handleUnlink(id, prior)}
                disabled={unlink.isPending && unlink.variables === id}
                className="shrink-0 text-muted-foreground hover:text-foreground disabled:opacity-50"
                aria-label={`Unlink ${billKey(prior)}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
            );
          })}
        </ul>
      )}

      {removed && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          Unlinked {billKey(removed)}.{" "}
          <button
            type="button"
            onClick={handleUndo}
            disabled={link.isPending}
            className="font-medium text-shakespeare-600 hover:underline disabled:opacity-50"
          >
            Undo
          </button>
        </p>
      )}

      <Dialog open={dialogOpen} onOpenChange={openDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Link to prior bill</DialogTitle>
            <DialogDescription>
              Find {billLabel} in an earlier session by bill number or title.
            </DialogDescription>
          </DialogHeader>
          <BillSearchBar
            value={query}
            onValueChange={setQuery}
            onSelect={handlePick}
            cycle={null}
            priorTo={cycle}
            excludeBillIds={[billId, ...links.map((l) => l.prior.id)]}
            placeholder="Bill number or title, e.g. SB 1"
            aria-label="Search prior bills"
            autoFocus
          />
          {link.isPending && (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Linking...
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
