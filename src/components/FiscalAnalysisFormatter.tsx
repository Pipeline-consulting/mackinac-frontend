import { ExternalLink } from "lucide-react";
import { ContentParser } from "@/components/ContentParser";
import { useOptionalResourcePanel } from "@/contexts/ResourcePanelContext";
import { getSourceBadge } from "@/utils/sourceLabels";
import {
  FISCAL_ANALYSES_SOURCE,
  FISCAL_ANALYSIS_DISCLAIMER,
  formatFiscalActLabel,
  formatFiscalAgencyLabel,
  formatFiscalBillLabel,
  formatFiscalDate,
  formatFiscalStageLabel,
  type FiscalBillRef,
  type FiscalPublicActRef,
} from "@/utils/formatFiscalAnalysis";

interface FiscalAnalysisFormatterProps {
  content: string;
  title?: string;
  agency?: string;
  analysisStage?: string;
  analysisDate?: string;
  bills?: FiscalBillRef[];
  publicActs?: FiscalPublicActRef[];
  fileUrl?: string;
  pageCount?: number;
  session?: string;
  disclaimer?: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

export function FiscalAnalysisFormatter({
  content,
  title,
  agency,
  analysisStage,
  analysisDate,
  bills = [],
  publicActs = [],
  fileUrl,
  pageCount,
  session,
  disclaimer,
  searchQuery = "",
  currentMatchIndex = 0,
  onMatchesFound,
}: FiscalAnalysisFormatterProps) {
  const resourcePanel = useOptionalResourcePanel();
  const badge = getSourceBadge(FISCAL_ANALYSES_SOURCE);
  const agencyLabel = formatFiscalAgencyLabel(agency);
  const stageLabel = formatFiscalStageLabel(analysisStage);
  const dateLabel = formatFiscalDate(analysisDate);
  const billLabels = bills.map(formatFiscalBillLabel).filter(Boolean);
  const actLabels = publicActs.map(formatFiscalActLabel).filter(Boolean);
  const subjects = publicActs
    .map((act) => (act.subject || "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const notice = (disclaimer || "").trim() || FISCAL_ANALYSIS_DISCLAIMER;

  return (
    <article className="mx-auto w-full max-w-[1000px]">
      <div className="rounded-md border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950 mb-6">
        {notice}
      </div>

      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>
            {badge.label}
          </span>
          {agency && (
            <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold text-foreground">
              {agency}
            </span>
          )}
          {stageLabel && (
            <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold text-foreground">
              {stageLabel}
            </span>
          )}
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {title || "Fiscal agency analysis"}
        </h1>

        <p className="mt-2 text-sm text-muted-foreground">
          {[agencyLabel, stageLabel, dateLabel].filter(Boolean).join(" · ")}
        </p>

        {(billLabels.length > 0 || actLabels.length > 0 || session || pageCount) && (
          <p className="mt-2 text-sm text-foreground">
            {[
              billLabels.join(", "),
              actLabels.join(", "),
              session ? `Session ${session}` : "",
              pageCount ? `${pageCount} page${pageCount === 1 ? "" : "s"}` : "",
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}

        {subjects.length > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">{subjects[0]}</p>
        )}

        {fileUrl && (
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(event) => {
              if (!resourcePanel || event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              resourcePanel.openResource({
                url: fileUrl,
                title: title || "Official fiscal analysis PDF",
                opener: event.currentTarget,
              });
            }}
            className="mt-3 inline-flex items-center gap-1 text-sm text-shakespeare-600 hover:text-shakespeare-700 hover:underline"
          >
            Official PDF on legislature.mi.gov
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </header>

      <ContentParser
        content={content}
        className="prose prose-base max-w-none prose-headings:font-semibold prose-h2:mt-8 prose-h2:mb-3 prose-h3:mt-6 prose-h3:mb-2"
        searchQuery={searchQuery}
        currentMatchIndex={currentMatchIndex}
        onMatchesFound={onMatchesFound}
      />
    </article>
  );
}
