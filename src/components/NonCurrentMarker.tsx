import { AlertTriangle, History } from "lucide-react";
import { cn } from "@/lib/utils";
import { nonCurrentOf, type NonCurrent, type NonCurrentItem } from "@/utils/nonCurrent";

/**
 * The one marker for a law or bill that is not current (PIP-1641): solid orange,
 * which no source badge uses (they are all pale fills), with
 * a clock icon, in every list and card; and a banner on a page that is read.
 */
export function NonCurrentBadge({ marker, className }: { marker: NonCurrent | null; className?: string }) {
  if (!marker) return null;
  return (
    <span
      title={marker.notice}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded border border-orange-800 bg-orange-700 px-1.5 py-0.5 text-[10px] font-semibold uppercase leading-none tracking-wide text-white",
        className
      )}
    >
      <History className="h-3 w-3" aria-hidden />
      {marker.label}
      {marker.detail ? ` · ${marker.detail}` : ""}
    </span>
  );
}

export function NonCurrentBanner({ marker, className }: { marker: NonCurrent | null; className?: string }) {
  if (!marker) return null;
  return (
    <div
      role="note"
      className={cn("mb-6 flex items-start gap-3 rounded-md border border-orange-300 bg-orange-50 px-4 py-3 text-orange-950", className)}
    >
      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-700" aria-hidden />
      <div className="text-sm">
        <p className="font-semibold uppercase tracking-wide">Not current: {marker.label.toLowerCase()}</p>
        <p className="mt-0.5">{marker.notice}</p>
      </div>
    </div>
  );
}

interface DocumentLike {
  source?: string;
  metadata?: { title?: string };
  raw_data?: { document_type?: string; is_repealed?: boolean; disclaimer?: string; legislative_cycle?: string; title?: string } | null;
}

/** What a document page shows above the text when the document is not current. */
export function NonCurrentDocumentBanner({ document }: { document: DocumentLike | null | undefined }) {
  const raw = document?.raw_data;
  const item: NonCurrentItem = {
    source: document?.source,
    documentType: raw?.document_type,
    title: document?.metadata?.title || raw?.title,
    isRepealed: raw?.is_repealed,
    disclaimer: raw?.disclaimer,
    legislativeCycle: raw?.legislative_cycle,
  };
  return <NonCurrentBanner marker={nonCurrentOf(item)} />;
}
