import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RELEVANCE_ALGO_VERSION } from "@/data/bills";
import { useComputeRelevance } from "@/hooks/useComputeRelevance";
import { cn } from "@/lib/utils";

/**
 * Below this completeness, show "Not enough data" instead of a misleading low %.
 * `bill_relevance_scores.not_enough_data` (PIP-1323) uses the same 0.4 to sort
 * these bills last, so change both together.
 */
const LOW_COMPLETENESS_THRESHOLD = 0.4;

interface RelevanceBadgeProps {
  billId: string;
  score: number | null;
  dataCompleteness?: number | null;
  /** Floored by the topic gate (PIP-1086). Score is 1; bill stays in the feed. */
  isExcluded?: boolean;
  /** Website topics that triggered the floor, for the tooltip. */
  exclusionTopics?: string[];
  /** Stored formula. Missing or not Formula C keeps the percent and allows a click. */
  algoVersion?: string | null;
  className?: string;
}

export function RelevanceBadge({
  billId,
  score,
  dataCompleteness = null,
  isExcluded = false,
  exclusionTopics = [],
  algoVersion = null,
  className,
}: RelevanceBadgeProps) {
  const { mutate, isPending } = useComputeRelevance();

  // Distinct from a genuine low score: number + "Out of scope", not just "1% relevant".
  if (isExcluded) {
    const topics = exclusionTopics.length
      ? `Mackinac does not engage on: ${exclusionTopics.join(", ")}`
      : "Every assigned topic is on Mackinac's always-exclude list";
    return (
      <span
        className={cn(
          "rounded-full border px-2 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground shrink-0",
          className
        )}
        title={topics}
      >
        {score ?? 1}% · Out of scope
      </span>
    );
  }

  if (score != null) {
    const incomplete =
      dataCompleteness != null && dataCompleteness < LOW_COMPLETENESS_THRESHOLD;
    const stale = algoVersion !== RELEVANCE_ALGO_VERSION;

    if (!incomplete && stale) {
      return (
        <button
          type="button"
          className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground shrink-0 hover:bg-accent disabled:opacity-50",
            className
          )}
          title="Recalculate with the current formula"
          disabled={isPending}
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            mutate(billId);
          }}
        >
          {isPending ? "Computing…" : `${score}% relevant`}
        </button>
      );
    }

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
