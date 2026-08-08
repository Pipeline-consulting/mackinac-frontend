import { FileText, Sparkles, ThumbsDown } from "lucide-react";

/**
 * Static AI Suggestion card matching the Figma Bill Detail design.
 * TODO: wire to a real position-suggestion service (confidence + citations).
 */
export function AiSuggestionCard() {
  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/80 p-4 space-y-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-sky-800">
        <Sparkles className="h-3.5 w-3.5" />
        AI Suggestion
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2 py-0.5 text-xs font-medium text-white">
          <ThumbsDown className="h-3 w-3" />
          Oppose
        </span>
        <span className="text-xs font-medium text-muted-foreground">
          85% Confidence
        </span>
      </div>

      <p className="text-sm leading-relaxed text-foreground/90">
        This bill reduces the corporate income tax rate in a way that conflicts
        with MCPP&apos;s published tax policy guidelines favoring a broader base
        and lower, flatter rates without carve-outs tied to firm size. Similar
        prior legislation was opposed.
      </p>

      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
          Basis &amp; Citations
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border bg-background/80 p-2.5 flex gap-2">
            <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Prior Bill
              </p>
              <p className="text-xs font-medium truncate">HB 3910 (2021)</p>
              <p className="text-[11px] text-muted-foreground line-clamp-2">
                Similar CIT cut; opposed by MCPP
              </p>
            </div>
          </div>
          <div className="rounded-lg border bg-background/80 p-2.5 flex gap-2">
            <FileText className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                Policy Doc
              </p>
              <p className="text-xs font-medium truncate">
                2022 Tax Policy Guidelines
              </p>
              <p className="text-[11px] text-muted-foreground line-clamp-2">
                §3.2 — Broad base, low rate
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
