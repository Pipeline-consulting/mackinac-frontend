import { ExternalLink } from "lucide-react";
import { ContentParser } from "@/components/ContentParser";
import { AG_OPINIONS_SOURCE, AG_OPINION_DISCLAIMER, AG_HISTORICAL_DISCLAIMER } from "@/constants/agOpinions";
import { useMclRefDocs } from "@/hooks/useMclRefDocs";
import { historicalAgKindLabel, shortAgOpinionHeading } from "@/utils/formatAgOpinion";
import { getSourceBadge } from "@/utils/sourceLabels";
import { constructSourceUrl } from "@/utils/urlUtils";

interface AgOpinionFormatterProps {
  content: string;
  title?: string;
  opinionLabel?: string;
  year?: number | string;
  mclSections?: string[];
  disclaimer?: string;
  historical?: boolean;
  recordType?: string;
  pdfPages?: string;
  volumeFile?: string;
  datePrecision?: string;
  bookYear?: number | string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

export function AgOpinionFormatter({
  content,
  title,
  opinionLabel,
  year,
  mclSections = [],
  disclaimer,
  historical = false,
  recordType,
  pdfPages,
  volumeFile,
  datePrecision,
  bookYear,
  searchQuery = "",
  currentMatchIndex = 0,
  onMatchesFound,
}: AgOpinionFormatterProps) {
  const badge = getSourceBadge(AG_OPINIONS_SOURCE);
  const mclDocs = useMclRefDocs(mclSections);
  const kindLabel = historical
    ? historicalAgKindLabel({ record_type: recordType })
    : badge.label;
  const place = [volumeFile, pdfPages].filter(Boolean).join(" · ");
  const bookYearOnly = historical && datePrecision !== "exact";
  const bookYearNote = bookYearOnly && bookYear ? `Year of the book: ${bookYear}` : "";
  const meta = [
    opinionLabel,
    bookYearOnly ? "" : year ? String(year) : "",
    place,
    bookYearNote,
  ].filter(Boolean).join(" · ");
  const notice = historical ? AG_HISTORICAL_DISCLAIMER : disclaimer || AG_OPINION_DISCLAIMER;

  return (
    <article className="mx-auto w-full max-w-[1000px]">
      <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-950 mb-6">
        {notice}
      </div>

      <header className="mb-6">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>
            {kindLabel}
          </span>
          {meta && <span className="text-sm text-muted-foreground">{meta}</span>}
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {shortAgOpinionHeading(title || opinionLabel || "Attorney General opinion")}
        </h1>

        {mclSections.length > 0 && (
          <div className="mt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
              MCL citations
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {mclSections.map((section) => {
                const docId = mclDocs.data?.get(section);
                const href = docId
                  ? `/regulation/${docId}`
                  : constructSourceUrl("Michigan Compiled Laws", section, undefined);
                const label = `MCL ${section}`;
                if (!href) {
                  return (
                    <span
                      key={section}
                      className="inline-flex items-center text-xs px-2 py-0.5 rounded-full border font-medium text-muted-foreground"
                    >
                      {label}
                    </span>
                  );
                }
                return (
                  <a
                    key={section}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium text-shakespeare-700 border-shakespeare-200 bg-shakespeare-50 hover:underline"
                  >
                    {label}
                    {!docId && <ExternalLink className="h-3 w-3" />}
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </header>

      <ContentParser
        content={content}
        className="prose prose-base max-w-none"
        searchQuery={searchQuery}
        currentMatchIndex={currentMatchIndex}
        onMatchesFound={onMatchesFound}
      />
    </article>
  );
}
