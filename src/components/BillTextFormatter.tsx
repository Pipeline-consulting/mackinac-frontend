import { Link } from "react-router-dom";
import { ContentParser } from "@/components/ContentParser";
import { getSourceBadge } from "@/utils/sourceLabels";
import { BILLS_SOURCE, BILL_TEXT_DISCLAIMER, billStatusLabel } from "@/utils/formatBillDocument";

interface BillTextFormatterProps {
  content: string;
  title?: string;
  billLabel?: string;
  billTitle?: string;
  session?: string;
  versionLabel?: string;
  status?: string;
  sponsor?: string;
  billTrackerUrl?: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

function internalPath(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url, window.location.origin);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return undefined;
  }
}

export function BillTextFormatter({
  content,
  title,
  billLabel,
  billTitle,
  session,
  versionLabel,
  status,
  sponsor,
  billTrackerUrl,
  searchQuery = "",
  currentMatchIndex = 0,
  onMatchesFound,
}: BillTextFormatterProps) {
  const badge = getSourceBadge(BILLS_SOURCE);
  const trackerPath = internalPath(billTrackerUrl);
  const heading = [billLabel, session ? `(${session})` : ""].filter(Boolean).join(" ") || title;

  return (
    <article className="mx-auto w-full max-w-[1000px]">
      <div className="rounded-md border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-950 mb-6">
        {BILL_TEXT_DISCLAIMER}
      </div>

      <header className="mb-8">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.className}`}>
            {badge.label}
          </span>
          {versionLabel && (
            <span className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold text-foreground">
              {versionLabel}
            </span>
          )}
        </div>

        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {heading || "Michigan bill"}
        </h1>

        {billTitle && <p className="mt-2 text-sm text-foreground">{billTitle}</p>}

        <p className="mt-2 text-sm text-muted-foreground">
          {[status ? `Status: ${billStatusLabel(status)}` : "", sponsor ? `Sponsor: ${sponsor}` : ""]
            .filter(Boolean)
            .join(" · ")}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
          {trackerPath && (
            <Link
              to={trackerPath}
              className="text-shakespeare-600 hover:text-shakespeare-700 hover:underline"
            >
              Open in Bill Tracker
            </Link>
          )}
        </div>
      </header>

      <ContentParser
        content={content}
        className="prose prose-base bill-text max-w-none"
        searchQuery={searchQuery}
        currentMatchIndex={currentMatchIndex}
        onMatchesFound={onMatchesFound}
      />
    </article>
  );
}
