import { useParams, useSearchParams } from "react-router-dom";
import { useProjects } from "@/contexts/ProjectsContext";
import { useHighlights } from "@/contexts/HighlightsContext";
import { DocumentEditor } from "@/components/projects/DocumentEditor";
import { DocumentViewerPanel } from "@/components/feed/DocumentViewerPanel";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";
import { WebsiteViewerPanel } from "@/components/projects/WebsiteViewerPanel";
import { NoteEditorPanel } from "@/components/projects/NoteEditorPanel";
import { HighlightEditorPanel } from "@/components/projects/HighlightEditorPanel";
import { PdfViewerPanel } from "@/components/projects/PdfViewerPanel";
import { LinkActionsProvider } from "@/contexts/LinkActionsContext";
import { useResourceSync } from "@/hooks/useResourceSync";
import { Download, Link2 } from "lucide-react";
import { toast } from "sonner";
import type { ResourceTabType } from "@/types/resourceTab";

export default function ResourcePopoutPage() {
  const { projectId } = useParams<{ projectId: string }>();
  // A popped-out resource is still the project's: its links offer "Save to project" (PIP-522).
  if (!projectId) return <ResourcePopout />;
  return (
    <LinkActionsProvider projectId={projectId}>
      <ResourcePopout />
    </LinkActionsProvider>
  );
}

function ResourcePopout() {
  const { projectId } = useParams<{ projectId: string }>();
  const [searchParams] = useSearchParams();

  const type = searchParams.get("type") as ResourceTabType | null;
  const id = searchParams.get("id");
  const imageUrl = searchParams.get("imageUrl");
  const imageName = searchParams.get("name");

  const { getProjectDocuments, getProjectNotes, getProjectFiles, downloadProjectFile, updateDocument, updateNote, createNote, syncProjectResources } = useProjects();
  const { getHighlightsForProject, updateHighlight, deleteHighlight, getAllTags } = useHighlights();

  // This window keeps its own copy of the project. Like the project page, it
  // picks up resources saved elsewhere (the main window, the extension) when it
  // regains focus, so a link saved there shows here as "Saved to this project".
  useResourceSync(projectId, syncProjectResources);

  const documents = projectId ? getProjectDocuments(projectId) : [];
  const notes = projectId ? getProjectNotes(projectId) : [];
  const files = projectId ? getProjectFiles(projectId) : [];
  const highlights = projectId ? getHighlightsForProject(projectId) : [];

  if (!type || !projectId) {
    return <div className="flex items-center justify-center h-screen text-muted-foreground">Invalid resource</div>;
  }

  if (type === "document" && id) {
    const doc = documents.find((d) => d.id === id);
    if (doc) {
      return (
        <div className="h-screen">
          <DocumentEditor
            document={doc}
            isSaving={false}
            onClose={() => window.close()}
            onContentChange={(content) => updateDocument(doc.id, { content, status: "complete" })}
            onTitleChange={(title) => updateDocument(doc.id, { title })}
            defaultProjectId={projectId}
          />
        </div>
      );
    }
    return (
      <div className="h-screen">
        <DocumentViewerPanel docId={id} hideSaveAction defaultProjectId={projectId} />
      </div>
    );
  }

  if (type === "linkedDoc" && id) {
    return (
      <div className="h-screen">
        <DocumentViewerPanel docId={id} hideSaveAction defaultProjectId={projectId} />
      </div>
    );
  }

  if (type === "archive" && id) {
    return (
      <div className="h-screen">
        <WebsiteViewerPanel archiveId={id} defaultProjectId={projectId} />
      </div>
    );
  }

  if (type === "pdf" && id) {
    const file = files.find((f) => f.id === id);
    if (file) {
      return (
        <div className="h-screen">
          <PdfViewerPanel file={file} defaultProjectId={projectId} onDownload={() => downloadProjectFile(file.id)} />
        </div>
      );
    }
  }

  if (type === "highlight" && id) {
    const highlight = highlights.find((h) => h.id === id);
    if (highlight) {
      return (
        <div className="h-screen">
          <HighlightEditorPanel
            highlight={highlight}
            existingTags={getAllTags()}
            onSave={(updates) => updateHighlight(highlight.id, updates)}
            onDelete={() => { deleteHighlight(highlight.id); window.close(); }}
            onClose={() => window.close()}
            hideProjectSelector
            hideHeader
          />
        </div>
      );
    }
  }

  if (type === "note") {
    const isNew = searchParams.get("newNote") === "1";
    const note = id ? notes.find((n) => n.id === id) ?? null : null;
    return (
      <div className="h-screen">
        <NoteEditorPanel
          note={note}
          isNew={isNew}
          onSave={async (title, content) => {
            if (isNew && projectId) {
              await createNote(projectId, title, content);
              toast.success("Note created");
            } else if (note) {
              await updateNote(note.id, { title, content });
              toast.success("Note saved");
            }
            window.close();
          }}
          onClose={() => window.close()}
        />
      </div>
    );
  }

  if (type === "screenshot" && imageUrl) {
    const name = imageName || "Screenshot";
    return (
      <div className="flex flex-col h-screen">
        <div className="flex-1 min-h-0 overflow-auto px-4 py-3">
          <p className="text-xs text-muted-foreground mb-3 truncate">{name}</p>
          <img src={imageUrl} alt={name} className="w-full object-contain" />
        </div>
        <div className="shrink-0 border-t border-border px-4 py-3 flex items-center justify-end gap-2">
          <button
            className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title="Copy link"
            onClick={() => { navigator.clipboard.writeText(imageUrl); toast.success("Link copied"); }}
          >
            <Link2 className="h-3.5 w-3.5" />
          </button>
          <a
            href={imageUrl}
            download={name}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </a>
        </div>
      </div>
    );
  }

  return <div className="flex items-center justify-center h-screen text-muted-foreground">Resource not found</div>;
}
