import type { ResourceTab } from "@/types/resourceTab";
import type { ProjectDocument } from "@/contexts/ProjectsContext";
import type { Highlight } from "@/contexts/HighlightsContext";
import { DocumentEditor } from "@/components/projects/DocumentEditor";
import { DocumentViewerPanel } from "@/components/feed/DocumentViewerPanel";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";
import { WebsiteViewerPanel } from "@/components/projects/WebsiteViewerPanel";
import { NoteEditorPanel } from "@/components/projects/NoteEditorPanel";
import { HighlightEditorPanel } from "@/components/projects/HighlightEditorPanel";
import { PdfViewerPanel } from "@/components/projects/PdfViewerPanel";
import { CandidateResourcePanel } from "@/components/projects/CandidateResourcePanel";
import { LinkActionsProvider } from "@/contexts/LinkActionsContext";
import { Download, Link2 } from "lucide-react";
import { toast } from "sonner";

interface ResourceTabContentProps {
  tab: ResourceTab;
  projectId: string;
  documents: ProjectDocument[];
  isSaving: boolean;
  allTags: string[];
  onClose: () => void;
  onContentChange: (docId: string, content: string) => void;
  onTitleChange: (docId: string, title: string) => void;
  onSaveNote: (title: string, content: string) => void;
  onSaveHighlight: (updates: { note: string; color: Highlight["color"]; tags: string[]; projectId: string | null }) => void;
  onDeleteHighlight: (id: string) => void;
  onDownloadFile: (fileId: string) => void;
  onApproveCandidate?: (runId: string, resourceId: string) => void;
  onRejectCandidate?: (runId: string, resourceId: string) => void;
}

/**
 * A project's open resource. A link clicked inside it offers "Open in new tab"
 * and "Save to project" and saves to this project (PIP-522).
 */
export function ResourceTabContent(props: ResourceTabContentProps) {
  return (
    <LinkActionsProvider projectId={props.projectId}>
      <ResourceTabBody {...props} />
    </LinkActionsProvider>
  );
}

function ResourceTabBody({
  tab,
  projectId,
  documents,
  isSaving,
  allTags,
  onClose,
  onContentChange,
  onTitleChange,
  onSaveNote,
  onSaveHighlight,
  onDeleteHighlight,
  onDownloadFile,
  onApproveCandidate,
  onRejectCandidate,
}: ResourceTabContentProps) {
  if (tab.type === "document") {
    const doc = documents.find((d) => d.id === tab.documentId);
    if (doc) {
      return (
        <DocumentEditor
          document={doc}
          isSaving={isSaving}
          onClose={onClose}
          onContentChange={(content) => onContentChange(doc.id, content)}
          onTitleChange={(title) => onTitleChange(doc.id, title)}
          defaultProjectId={projectId}
        />
      );
    }
    if (tab.documentId) {
      return <DocumentViewerPanel docId={tab.documentId} hideSaveAction defaultProjectId={projectId} />;
    }
  }

  if (tab.type === "linkedDoc" && tab.documentId) {
    return <DocumentViewerPanel docId={tab.documentId} hideSaveAction defaultProjectId={projectId} />;
  }

  if (tab.type === "pdf" && tab.pdfFile) {
    return (
      <PdfViewerPanel
        file={tab.pdfFile}
        defaultProjectId={projectId}
        onDownload={() => onDownloadFile(tab.pdfFile!.id)}
      />
    );
  }

  if (tab.type === "highlight" && tab.highlight) {
    return (
      <HighlightEditorPanel
        highlight={tab.highlight}
        existingTags={allTags}
        onSave={onSaveHighlight}
        onDelete={() => onDeleteHighlight(tab.highlight!.id)}
        onClose={onClose}
        hideProjectSelector
        hideHeader
      />
    );
  }

  if (tab.type === "archive" && tab.archiveId) {
    return <WebsiteViewerPanel archiveId={tab.archiveId} url={tab.url} defaultProjectId={projectId} />;
  }

  if (tab.type === "screenshot" && tab.screenshot) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex-1 min-h-0 overflow-auto px-4 py-3">
          <p className="text-xs text-muted-foreground mb-3 truncate">{tab.screenshot.name}</p>
          <img src={tab.screenshot.imageUrl} alt={tab.screenshot.name} className="w-full object-contain" />
        </div>
        <div className="shrink-0 border-t border-border px-4 py-3 flex items-center justify-end gap-2">
          <button
            className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title="Copy link"
            onClick={() => {
              navigator.clipboard.writeText(tab.screenshot!.imageUrl);
              toast.success("Link copied");
            }}
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
          <a
            href={tab.screenshot.imageUrl}
            download={tab.screenshot.name}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </a>
        </div>
      </div>
    );
  }

  if (tab.type === "note") {
    return (
      <NoteEditorPanel
        note={tab.note}
        isNew={!!tab.isNewNote}
        onSave={onSaveNote}
        onClose={onClose}
      />
    );
  }

  if (tab.type === "candidateResource" && tab.candidate) {
    const handleApprove = (runId: string, resourceId: string) => {
      onApproveCandidate?.(runId, resourceId);
    };
    const handleReject = (runId: string, resourceId: string) => {
      onRejectCandidate?.(runId, resourceId);
    };
    return (
      <CandidateResourcePanel
        candidate={tab.candidate}
        projectId={projectId}
        onApprove={handleApprove}
        onReject={handleReject}
        onClose={onClose}
      />
    );
  }

  return null;
}
