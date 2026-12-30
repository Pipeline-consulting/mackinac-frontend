import {
  HelpCircle,
  Loader2,
  Minus,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { AiGeneratedMeta } from "@/components/feed/AiGeneratedMeta";
import { Button } from "@/components/ui/button";
import {
  useAiPositionSuggestion,
  useGenerateAiPositionSuggestion,
  useIsGeneratingSuggestion,
} from "@/hooks/useAiPositionSuggestion";
import type { AiSuggestedPosition } from "@/lib/api";
import { useNewUI } from "@/hooks/useNewUI";
import { cn } from "@/lib/utils";

const POSITION_STYLES: Record<
  Exclude<AiSuggestedPosition, "no_position">,
  { label: string; className: string; Icon: typeof ThumbsUp }
> = {
  support: { label: "Support", className: "bg-emerald-600", Icon: ThumbsUp },
  oppose: { label: "Oppose", className: "bg-red-600", Icon: ThumbsDown },
  neutral: { label: "Neutral", className: "bg-amber-600", Icon: Minus },
};

/** The badge colours in the redesign (PIP-1561). */
const NEW_UI_POSITION_CLASSES: Record<Exclude<AiSuggestedPosition, "no_position">, string> = {
  support: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200",
  oppose: "border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200",
  neutral: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200",
};

interface AiSuggestionCardProps {
  billId: string;
  /** "HB 4001", named in the message when a run fails. */
  billLabel?: string;
  className?: string;
}

/**
 * AI Suggestion card — shows the derived MCPP position suggestion from
 * ai_position_suggestions, or a Generate button when none exists, and a
 * Regenerate control on one that does (it asks the API with force=true and
 * replaces the stored suggestion). Never pre-fills the human PositionSelect.
 */
export function AiSuggestionCard({ billId, billLabel, className }: AiSuggestionCardProps) {
  const { data: suggestion, isLoading } = useAiPositionSuggestion(billId);
  const generate = useGenerateAiPositionSuggestion();
  const { enabled: newUI } = useNewUI();

  const pending = useIsGeneratingSuggestion(billId);
  const generatedMeta = (createdAt: string) => (
    <AiGeneratedMeta
      date={createdAt}
      note="Requires human review"
      regenerating={pending}
      onRegenerate={() => generate.mutate({ billId, force: true, billLabel })}
    />
  );

  return (
    <div
      className={cn(
        newUI
          ? "space-y-3 rounded-lg border bg-card p-4"
          : "rounded-xl border border-sky-200 bg-sky-50/80 p-4 space-y-3",
        className
      )}
    >
      <div className={cn("flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide", newUI ? "text-muted-foreground" : "text-sky-800")}>
        <Sparkles className={cn("h-3.5 w-3.5", newUI && "text-shakespeare-600")} />
        AI Suggestion
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : !suggestion ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            No suggestion generated yet.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-6 px-2 text-[10px] shrink-0"
            disabled={pending}
            onClick={() => generate.mutate({ billId, billLabel })}
          >
            {pending ? (
              <>
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                Generating…
              </>
            ) : (
              <>
                <Sparkles className="h-3 w-3 mr-1" />
                Generate
              </>
            )}
          </Button>
        </div>
      ) : suggestion.position === "no_position" ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-500 px-2 py-0.5 text-xs font-medium text-white dark:bg-slate-700 dark:text-slate-100">
              <HelpCircle className="h-3 w-3" />
              No position
            </span>
            {suggestion.confidence != null && (
              <span className="text-xs font-medium text-muted-foreground">
                {Math.round(suggestion.confidence * 100)}% Confidence
              </span>
            )}
          </div>
          <p className="text-sm leading-relaxed text-foreground/90">
            {suggestion.basis_summary ??
              "No published recommendation reasonably applies to this bill. A position may already exist in email or memory — it just is not recorded here."}
          </p>
          {generatedMeta(suggestion.created_at)}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <PositionBadge position={suggestion.position} />
            {suggestion.confidence != null && (
              <span className="text-xs font-medium text-muted-foreground">
                {Math.round(suggestion.confidence * 100)}% Confidence
              </span>
            )}
            {!suggestion.used_full_text && (
              <span
                className="text-[10px] text-amber-700 dark:text-amber-300"
                title="Generated from title and description only; full bill text was unavailable."
              >
                Limited bill text
              </span>
            )}
          </div>

          {suggestion.basis_summary && (
            <p className="text-sm leading-relaxed text-foreground/90">
              {suggestion.basis_summary}
            </p>
          )}

          {generatedMeta(suggestion.created_at)}
        </>
      )}
    </div>
  );
}

function PositionBadge({
  position,
}: {
  position: Exclude<AiSuggestedPosition, "no_position">;
}) {
  const { enabled: newUI } = useNewUI();
  const { label, className, Icon } = POSITION_STYLES[position];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
        newUI ? ["border", NEW_UI_POSITION_CLASSES[position]] : ["text-white", className]
      )}
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}
