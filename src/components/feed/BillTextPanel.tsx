import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { prepareSnapshotHtml } from "@/utils/iframeSnapshotUtils";
import { useBillDocumentHtml } from "@/hooks/useBillDetail";
import { hasReadableBillText } from "@/utils/billTextHtml";
import {
  billDocumentLabel,
  isLaterBillStage,
  pickDefaultBillDocument,
  sortBillTextVersions,
  type DbBillDocument,
} from "@/data/bills";

const TEXT_NOT_AVAILABLE = "Text not yet available from the Legislature.";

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
  // Parents may pass a fresh array each render; key on the ids so the chip the
  // user picked is not reset by an unrelated re-render.
  const documentIds = documents.map((d) => d.id).join(",");
  const versions = useMemo(
    () => sortBillTextVersions(documents, fullTextUrl),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [documentIds, fullTextUrl]
  );
  const defaultDoc = useMemo(
    () => pickDefaultBillDocument(documents, fullTextUrl),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [documentIds, fullTextUrl]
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferredDocumentId, defaultDoc?.id, documentIds]);

  const selectedMeta = documents.find((d) => d.id === selectedId) ?? defaultDoc;

  const {
    data: htmlRow,
    isLoading,
    isFetching,
    error,
  } = useBillDocumentHtml(selectedId);

  if (documents.length === 0) {
    return <p className="text-sm text-muted-foreground">{TEXT_NOT_AVAILABLE}</p>;
  }

  const html = hasReadableBillText(htmlRow?.html_content) ? htmlRow!.html_content : null;
  const snapshotHtml = html ? prepareSnapshotHtml(html) : "";
  const showLoading = (isLoading || isFetching) && !html;

  const seenLabels = new Map<string, number>();
  const chipLabels = new Map(
    versions.map((doc) => {
      const label = billDocumentLabel(doc);
      const seen = seenLabels.get(label) ?? 0;
      seenLabels.set(label, seen + 1);
      return [doc.id, seen === 0 ? label : `${label} (earlier${seen > 1 ? ` ${seen}` : ""})`] as const;
    })
  );

  const selectedLabel = selectedMeta ? chipLabels.get(selectedMeta.id) ?? "" : "";
  const defaultLabel = defaultDoc ? chipLabels.get(defaultDoc.id) ?? "" : "";
  const laterStages = selectedMeta && selectedMeta.id === defaultDoc?.id
    ? [...new Set(versions.filter((doc) => isLaterBillStage(doc)).map(billDocumentLabel))]
    : [];
  let versionNote = "";
  if (selectedMeta && defaultDoc) {
    if (isLaterBillStage(selectedMeta)) {
      // A concurrence or Public Act comes after any engrossed or enrolled text.
      versionNote = `Viewing: ${selectedLabel}`;
    } else if (selectedMeta.id !== defaultDoc.id) {
      versionNote = `Viewing: ${selectedLabel} · latest is ${defaultLabel}`;
    } else if (!isLaterBillStage(defaultDoc) && ["Enrolled", "Engrossed", "Introduced"].includes(selectedLabel)) {
      versionNote = laterStages.length
        ? `Latest ${selectedLabel} version · ${laterStages.join(" and ")} also available`
        : `Latest version: ${selectedLabel}`;
    } else {
      versionNote = `Showing: ${selectedLabel}`;
    }
  }

  return (
    <div className="space-y-3">
      {versionNote && (
        <p className="text-xs font-medium text-foreground/80">{versionNote}</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {versions.map((doc) => {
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
                {chipLabels.get(doc.id)}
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
        <p className="text-sm text-muted-foreground">{TEXT_NOT_AVAILABLE}</p>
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
