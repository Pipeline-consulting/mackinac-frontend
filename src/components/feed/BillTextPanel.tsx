import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { prepareSnapshotHtml } from "@/utils/iframeSnapshotUtils";
import { useBillDocumentHtml } from "@/hooks/useBillDetail";
import {
  billDocumentLabel,
  pickDefaultBillDocument,
  type DbBillDocument,
} from "@/data/bills";

interface BillTextPanelProps {
  documents: DbBillDocument[];
  fullTextUrl?: string | null;
  /** When set, jump to this document version (e.g. from Documents tab). */
  preferredDocumentId?: string | null;
}

export function BillTextPanel({
  documents,
  fullTextUrl,
  preferredDocumentId,
}: BillTextPanelProps) {
  const defaultDoc = useMemo(
    () => pickDefaultBillDocument(documents, fullTextUrl),
    [documents, fullTextUrl]
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    () => defaultDoc?.id ?? null
  );

  useEffect(() => {
    if (preferredDocumentId && documents.some((d) => d.id === preferredDocumentId)) {
      setSelectedId(preferredDocumentId);
      return;
    }
    setSelectedId(defaultDoc?.id ?? null);
  }, [preferredDocumentId, defaultDoc?.id, documents]);

  const selectedMeta = documents.find((d) => d.id === selectedId) ?? defaultDoc;

  const {
    data: htmlRow,
    isLoading,
    isFetching,
    error,
  } = useBillDocumentHtml(selectedId);

  if (documents.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No bill text available for this bill.
      </p>
    );
  }

  const html = htmlRow?.html_content?.trim() ? htmlRow.html_content : null;
  const snapshotHtml = html ? prepareSnapshotHtml(html) : "";
  const showLoading = (isLoading || isFetching) && !html;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {documents.map((doc) => {
            const selected = doc.id === selectedId;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => setSelectedId(doc.id)}
                className={cn(
                  "text-[11px] px-2.5 py-1 rounded border font-medium transition-colors",
                  selected
                    ? "bg-shakespeare-50 border-shakespeare-200 text-shakespeare-800"
                    : "bg-muted/30 text-muted-foreground hover:bg-muted/50"
                )}
              >
                {billDocumentLabel(doc)}
              </button>
            );
          })}
        </div>
        {selectedMeta?.file_url && (
          <a
            href={selectedMeta.file_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-shakespeare-600 hover:underline shrink-0"
          >
            Open on legislature.mi.gov
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>

      {showLoading && (
        <div className="flex items-center justify-center min-h-[60vh] rounded-md border bg-muted/20">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {error && !showLoading && (
        <p className="text-sm text-destructive">Failed to load bill text.</p>
      )}

      {!showLoading && !error && !html && (
        <p className="text-sm text-muted-foreground">
          Bill text HTML is not available for this version.
        </p>
      )}

      {!showLoading && html && (
        <div className="rounded-md border overflow-hidden bg-white min-h-[60vh]">
          <iframe
            key={selectedId}
            title={`Bill text — ${selectedMeta ? billDocumentLabel(selectedMeta) : "document"}`}
            srcDoc={snapshotHtml}
            sandbox="allow-same-origin"
            className="w-full min-h-[60vh] h-[65vh] border-0 bg-white"
          />
        </div>
      )}
    </div>
  );
}
