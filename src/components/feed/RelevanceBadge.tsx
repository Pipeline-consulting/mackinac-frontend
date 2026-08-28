import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useComputeRelevance } from "@/hooks/useComputeRelevance";
import { cn } from "@/lib/utils";

/** Below this completeness, show "Not enough data" instead of a misleading low %. */
const LOW_COMPLETENESS_THRESHOLD = 0.4;

interface RelevanceBadgeProps {
  billId: string;
  score: number | null;
  dataCompleteness?: number | null;
  /** Gated out by the topic exclusion gate (PIP-978). Score is null by design. */
  isExcluded?: boolean;
  /** Website topics that triggered the exclusion, for the tooltip. */
  exclusionTopics?: string[];
  className?: string;
}

export function RelevanceBadge({
  billId,
  score,
  dataCompleteness = null,
  isExcluded = false,
  exclusionTopics = [],
  className,
}: RelevanceBadgeProps) {
  const { mutate, isPending } = useComputeRelevance();

  // Checked before the null-score branch: an excluded bill has no score by
  // design, so it would otherwise fall through to the "Relevance" button and
  // invite someone to score a bill the gate has already ruled out.
  if (isExcluded) {
    return (
      <span
        className={cn(
          "rounded-full border px-2 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground shrink-0",
          className
        )}
        title={
          exclusionTopics.length
            ? `Excluded — Mackinac does not engage on: ${exclusionTopics.join(", ")}`
            : "Excluded from the feed by the topic relevance gate"
        }
      >
        Excluded
      </span>
    );
  }

  if (score != null) {
    const incomplete =
      dataCompleteness != null && dataCompleteness < LOW_COMPLETENESS_THRESHOLD;

    return (
      <span
        className={cn(
          "rounded-full border px-2 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground shrink-0",
          className
        )}
        title={
          incomplete
            ? `Score ${score}% but data completeness is low (${Math.round(dataCompleteness * 100)}%)`
            : undefined
        }
      >
        {incomplete ? "Not enough data" : `${score}% relevant`}
      </span>
    );
  }

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className={cn("h-6 px-2 text-[10px] shrink-0", className)}
      disabled={isPending}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        mutate(billId);
      }}
    >
      {isPending ? (
        <>
          <Loader2 className="h-3 w-3 mr-1 animate-spin" />
          Computing…
        </>
      ) : (
        <>
          <Sparkles className="h-3 w-3 mr-1" />
          Relevance
        </>
      )}
    </Button>
  );
}
