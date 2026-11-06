import { useMemo } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { prepareSnapshotHtml } from "@/utils/iframeSnapshotUtils";
import { useBillDocumentHtml } from "@/hooks/useBillDetail";
import { hasReadableBillText } from "@/utils/billTextHtml";

/** A stored legislature page, sandboxed so its scripts and links stay inert. */
export function BillHtmlFrame({
  html,
  title,
  className,
}: {
  html: string;
  title: string;
  className?: string;
}) {
  const snapshotHtml = useMemo(() => prepareSnapshotHtml(html), [html]);
  return (
    <div className="rounded-md border overflow-hidden bg-white">
      <iframe
        title={title}
        srcDoc={snapshotHtml}
        sandbox="allow-same-origin"
        className={cn("w-full min-h-[60vh] h-[65vh] border-0 bg-white", className)}
      />
    </div>
  );
}

/**
 * An analysis stored next to the bill text, shown in place on the Documents
 * tab. Full text only ever shows versions of the bill (FB-15).
 */
export function StoredAnalysisText({
  documentId,
  label,
  frameClassName,
}: {
  documentId: string;
  label: string;
  /** Overrides the frame's size, e.g. taller in the larger bill view. */
  frameClassName?: string;
}) {
  const { data, isLoading, error } = useBillDocumentHtml(documentId);
  const html = useMemo(
    () => (hasReadableBillText(data?.html_content) ? data!.html_content : null),
    [data]
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[30vh] rounded-md border bg-muted/20">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (error) {
    return <p className="text-sm text-destructive">Failed to load this analysis.</p>;
  }
  if (!html) {
    return <p className="text-sm text-muted-foreground">This analysis&apos;s text isn&apos;t available.</p>;
  }
  return <BillHtmlFrame html={html} title={label} className={cn("min-h-[50vh] h-[55vh]", frameClassName)} />;
}
