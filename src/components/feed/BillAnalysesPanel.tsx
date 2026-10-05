import { useMemo } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { ContentParser } from "@/components/ContentParser";
import { useBillAnalysisContent } from "@/hooks/useBillDetail";
import {
  fiscalAnalysisStageLabel,
  type DbFiscalAgencyAnalysis,
} from "@/data/bills";
import { formatFiscalAnalysisBody } from "@/utils/formatFiscalAnalysis";

interface BillAnalysesPanelProps {
  analyses: DbFiscalAgencyAnalysis[];
  selectedId?: string | null;
  onSelectedIdChange?: (id: string) => void;
}

export function BillAnalysesPanel({
  analyses,
  selectedId,
  onSelectedIdChange,
}: BillAnalysesPanelProps) {
  const resolvedId =
    selectedId && analyses.some((item) => item.id === selectedId)
      ? selectedId
      : analyses[0]?.id ?? null;

  const selected = analyses.find((item) => item.id === resolvedId) ?? null;
  const body = useBillAnalysisContent(resolvedId);
  const formattedBody = useMemo(
    () => formatFiscalAnalysisBody(body.data?.content) || body.data?.content || "",
    [body.data?.content]
  );

  if (analyses.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No House or Senate Fiscal Agency analyses are stored for this bill yet.
      </p>
    );
  }

  return (
    <div className="grid gap-3 md:grid-cols-[220px_1fr]">
      <ul className="space-y-2">
        {analyses.map((item) => {
          const selectedItem = item.id === resolvedId;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelectedIdChange?.(item.id)}
                className={cn(
                  "w-full rounded-md border p-3 text-left transition-colors",
                  selectedItem
                    ? "border-shakespeare-200 bg-shakespeare-50"
                    : "hover:bg-muted/40"
                )}
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-shakespeare-700">
                  {item.agency}
                </p>
                <p className="text-sm font-medium capitalize">
                  {fiscalAnalysisStageLabel(item.analysis_stage)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.analysis_date
                    ? format(new Date(item.analysis_date + "T12:00:00"), "MMM d, yyyy")
                    : "Date not listed"}
                  {item.page_count ? ` · ${item.page_count} pages` : ""}
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="rounded-md border p-4 min-h-[240px]">
        {body.isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading analysis…
          </div>
        ) : body.error ? (
          <p className="text-sm text-destructive">
            {body.error.message || "Failed to load this analysis."}
          </p>
        ) : selected ? (
          <>
            <h4 className="text-sm font-semibold">
              {body.data?.title || selected.title || "Fiscal agency analysis"}
            </h4>
            <p className="mt-1 text-xs text-muted-foreground">
              {selected.link_text ||
                fiscalAnalysisStageLabel(selected.analysis_stage)}
            </p>
            <a
              href={selected.file_url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-xs text-shakespeare-600 hover:underline"
            >
              Open official PDF on legislature.mi.gov
              <ExternalLink className="h-3 w-3" />
            </a>
            {formattedBody ? (
              <div className="mt-4">
                <ContentParser
                  content={formattedBody}
                  className="prose prose-sm max-w-none prose-headings:font-semibold"
                />
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                No extracted text for this file.
              </p>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}
