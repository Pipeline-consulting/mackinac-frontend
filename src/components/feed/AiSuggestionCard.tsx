import {
  FileText,
  HelpCircle,
  Loader2,
  Minus,
  RefreshCw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useAiPositionSuggestion,
  useGenerateAiPositionSuggestion,
} from "@/hooks/useAiPositionSuggestion";
import type { AiSuggestedPosition } from "@/lib/api";
import { cn } from "@/lib/utils";

const POSITION_STYLES: Record<
  Exclude<AiSuggestedPosition, "no_position">,
  { label: string; className: string; Icon: typeof ThumbsUp }
> = {
  support: { label: "Support", className: "bg-emerald-600", Icon: ThumbsUp },
  oppose: { label: "Oppose", className: "bg-red-600", Icon: ThumbsDown },
  neutral: { label: "Neutral", className: "bg-amber-600", Icon: Minus },
};

interface AiSuggestionCardProps {
  billId: string;
}

/**
 * AI Suggestion card (PIP-856 Tier T4 / PIP-993) — shows the derived MCPP
 * position suggestion from ai_position_suggestions, or a Generate button
 * when none exists. Never pre-fills the human PositionSelect (PIP-855).
 */
export function AiSuggestionCard({ billId }: AiSuggestionCardProps) {
  const { data: suggestion, isLoading } = useAiPositionSuggestion(billId);
  const generate = useGenerateAiPositionSuggestion();

  const pending = generate.isPending;

  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-sky-800">
          <Sparkles className="h-3.5 w-3.5" />
          AI Suggestion
        </div>
        {suggestion && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-[10px] text-muted-foreground"
            disabled={pending}
            onClick={() => generate.mutate({ billId, force: true })}
            title="Regenerate suggestion"
          >
            {pending ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <RefreshCw className="h-3 w-3" />
            )}
          </Button>
        )}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : !suggestion ? (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            No AI summary created yet.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-6 px-2 text-[10px] shrink-0"
            disabled={pending}
            onClick={() => generate.mutate({ billId })}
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
            <span className="inline-flex items-center gap-1 rounded-md bg-slate-500 px-2 py-0.5 text-xs font-medium text-white">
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
          {suggestion.citations.length > 0 && (
            <CitationGrid citations={suggestion.citations} />
          )}
          <GeneratedAt date={suggestion.created_at} />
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
                className="text-[10px] text-amber-700"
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

          {suggestion.citations.length > 0 && (
            <CitationGrid citations={suggestion.citations} />
          )}

          <GeneratedAt date={suggestion.created_at} />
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
  const { label, className, Icon } = POSITION_STYLES[position];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-white",
        className
      )}
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

function CitationGrid({
  citations,
}: {
  citations: Array<{
    vector_id?: string;
    source_type?: string | null;
    source_url?: string | null;
    title?: string | null;
    section?: string | null;
    excerpt?: string | null;
  }>;
}) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        Basis &amp; Citations
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {citations.map((citation, i) => (
          <div
            key={citation.vector_id ?? i}
            className="rounded-lg border bg-background/80 p-2.5 flex gap-2"
          >
            <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {citation.source_type?.replace(/_/g, " ") || "Policy Doc"}
              </p>
              <p className="text-xs font-medium truncate">
                {citation.source_url ? (
                  <a
                    href={citation.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    {citation.title ?? "Source"}
                  </a>
                ) : (
                  citation.title ?? "Source"
                )}
                {citation.section ? ` — ${citation.section}` : null}
              </p>
              <p className="text-[11px] text-muted-foreground line-clamp-2">
                {citation.excerpt}
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GeneratedAt({ date }: { date: string }) {
  const parsed = new Date(date);
  const formatted = Number.isNaN(parsed.getTime())
    ? date
    : parsed.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
  return (
    <p className="text-[10px] text-muted-foreground">
      Generated on {formatted} · Requires human review
    </p>
  );
}
