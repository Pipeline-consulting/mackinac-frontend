import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { prepareSnapshotHtml } from "@/utils/iframeSnapshotUtils";
import { useBillDocumentHtml } from "@/hooks/useBillDetail";
import { hasReadableBillText } from "@/utils/billTextHtml";
import {
  billDocumentLabel,
  billTextStage,
  billVersionLabels,
  defaultBillTextVersion,
  sortBillTextVersions,
  type DbBillDocument,
} from "@/data/bills";

const TEXT_NOT_AVAILABLE = "Text not yet available from the Legislature.";
// An older bill's text is not coming, so it never says "yet".
const BILL_TEXT_MISSING = "Bill text isn't available for this bill.";
const VERSION_TEXT_MISSING = "This version's text isn't available.";

interface BillTextPanelProps {
  /** Versions of the bill text; each gets a chip. */
  documents: DbBillDocument[];
  /**
   * Analyses stored next to the bill text. They are not versions, so they get
   * no chip of their own, but `preferredDocumentId` can open one (Documents tab
   * "View text").
   */
  analysisDocuments?: DbBillDocument[];
  fullTextUrl?: string | null;
  /** When set, jump to this document (e.g. from Documents tab). */
  preferredDocumentId?: string | null;
  /** Current-session text may still be published; older bills' text is not coming. */
  isCurrentSession?: boolean;
  /** The bill has analyses on the Documents tab. */
  hasAnalyses?: boolean;
  /** Switches the sheet to its Documents tab; without it there is no link. */
  onShowDocuments?: () => void;
}

/** Everything the order and labels read, so a refetch that changes any of it re-sorts. */
function documentsKey(docs: DbBillDocument[]): string {
  return docs.map((d) => `${d.id}|${d.document_type}|${d.file_url}|${d.created_at}`).join(",");
}

export function BillTextPanel({
  documents,
  analysisDocuments = [],
  fullTextUrl,
  preferredDocumentId,
  isCurrentSession = true,
  hasAnalyses = false,
  onShowDocuments,
}: BillTextPanelProps) {
  // Parents may pass a fresh array each render; key on the contents so the
  // chip the user picked is not reset by an unrelated re-render.
  const versionsKey = documentsKey(documents);
  const versions = useMemo(
    () => sortBillTextVersions(documents, fullTextUrl),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [versionsKey, fullTextUrl]
  );
  const defaultDoc = useMemo(
    () => defaultBillTextVersion(versions, fullTextUrl),
    [versions, fullTextUrl]
  );
  const analysisKey = documentsKey(analysisDocuments);
  const analysisDocs = useMemo(
    () => sortBillTextVersions(analysisDocuments),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [analysisKey]
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    () => defaultDoc?.id ?? null
  );
  // True while the shown version is the panel's own pick, not the user's. Only
  // then may it move on to an earlier version when this one has no text.
  const [autoPicked, setAutoPicked] = useState(true);

  useEffect(() => {
    const preferred = Boolean(
      preferredDocumentId &&
        [...versions, ...analysisDocs].some((d) => d.id === preferredDocumentId)
    );
    setSelectedId(preferred ? preferredDocumentId! : defaultDoc?.id ?? null);
    setAutoPicked(!preferred);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferredDocumentId, defaultDoc?.id, versionsKey, analysisKey]);

  const selectedAnalysis = analysisDocs.find((d) => d.id === selectedId) ?? null;
  const selectedMeta =
    selectedAnalysis ?? versions.find((d) => d.id === selectedId) ?? defaultDoc;

  const {
    data: htmlRow,
    isLoading,
    isFetching,
    error,
  } = useBillDocumentHtml(selectedId);

  const html = useMemo(
    () => (hasReadableBillText(htmlRow?.html_content) ? htmlRow!.html_content : null),
    [htmlRow]
  );
  const snapshotHtml = useMemo(() => (html ? prepareSnapshotHtml(html) : ""), [html]);
  const selectedLoaded = htmlRow?.id === selectedId && !isFetching;

  // The default (say a Public Act stored as a blank or firewall page) can have
  // no text while an earlier version does: open the newest version that has
  // some. If none has, go back to the default and say the text is missing.
  useEffect(() => {
    if (!autoPicked || !selectedLoaded || html || error) return;
    const index = versions.findIndex((d) => d.id === selectedId);
    const next = index >= 0 ? versions[index + 1] : undefined;
    if (next) {
      setSelectedId(next.id);
    } else {
      setAutoPicked(false);
      setSelectedId(defaultDoc?.id ?? null);
    }
  }, [autoPicked, selectedLoaded, html, error, versions, selectedId, defaultDoc?.id]);

  const versionLabels = useMemo(() => billVersionLabels(versions), [versions]);
  const analysisLabels = useMemo(() => billVersionLabels(analysisDocs), [analysisDocs]);

  if (documents.length === 0 && !selectedAnalysis) {
    if (isCurrentSession) {
      return <p className="text-sm text-muted-foreground">{TEXT_NOT_AVAILABLE}</p>;
    }
    return (
      <p className="text-sm text-muted-foreground">
        {BILL_TEXT_MISSING}
        {hasAnalyses && onShowDocuments && (
          <>
            {" Analyses are on the "}
            <button
              type="button"
              onClick={onShowDocuments}
              className="font-medium text-shakespeare-600 hover:underline"
            >
              Documents tab
            </button>
            .
          </>
        )}
      </p>
    );
  }

  // While the panel moves past a version with no text, keep the spinner up
  // instead of flashing "Text not yet available" for each one.
  const fallingBack = autoPicked && selectedLoaded && !html && !error;
  const showLoading = ((isLoading || isFetching) && !html) || fallingBack;
  const labelOf = (doc: DbBillDocument | null) =>
    doc ? versionLabels.get(doc.id) ?? analysisLabels.get(doc.id) ?? billDocumentLabel(doc) : "";
  const selectedLabel = labelOf(selectedMeta);
  const defaultLabel = labelOf(defaultDoc);
  // The default is the bill's best stage (Public Act, then enrolled, concurred,
  // engrossed, introduced). A document of no known stage is shown as it is.
  const defaultStage = defaultDoc ? billTextStage(defaultDoc) : null;

  let versionNote = "";
  if (selectedMeta && defaultDoc) {
    if (selectedMeta.id !== defaultDoc.id) {
      if (autoPicked) {
        versionNote = `${defaultLabel} text not available · showing ${selectedLabel}`;
      } else {
        versionNote = defaultStage
          ? `Viewing: ${selectedLabel} · latest is ${defaultLabel}`
          : `Viewing: ${selectedLabel}`;
      }
    } else if (defaultStage === "public act") {
      versionNote = "Public Act (enacted text)";
    } else if (defaultStage) {
      versionNote = `Latest version: ${selectedLabel}`;
    } else {
      versionNote = `Showing: ${selectedLabel}`;
    }
  } else if (selectedAnalysis) {
    versionNote = `Viewing: ${selectedLabel}`;
  }

  // An analysis opened from the Documents tab shows as one more chip while open.
  const chips = selectedAnalysis ? [...versions, selectedAnalysis] : versions;
  const pick = (id: string) => {
    setAutoPicked(false);
    setSelectedId(id);
  };

  return (
    <div className="space-y-3">
      {versionNote && (
        <p className="text-xs font-medium text-foreground/80">{versionNote}</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {chips.map((doc) => {
            const selected = doc.id === selectedId;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => pick(doc.id)}
                className={cn(
                  "text-[11px] px-2.5 py-1 rounded border font-medium transition-colors",
                  selected
                    ? "bg-shakespeare-50 border-shakespeare-200 text-shakespeare-800"
                    : "bg-muted/30 text-muted-foreground hover:bg-muted/50"
                )}
              >
                {labelOf(doc)}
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
          {isCurrentSession ? TEXT_NOT_AVAILABLE : VERSION_TEXT_MISSING}
        </p>
      )}

      {!showLoading && html && (
        <div className="rounded-md border overflow-hidden bg-white min-h-[60vh]">
          <iframe
            key={selectedId}
            title={`Bill text — ${selectedLabel || "document"}`}
            srcDoc={snapshotHtml}
            sandbox="allow-same-origin"
            className="w-full min-h-[60vh] h-[65vh] border-0 bg-white"
          />
        </div>
      )}
    </div>
  );
}
