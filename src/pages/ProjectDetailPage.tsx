import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus, FileText, MoreHorizontal, Pencil, Trash2, Search, X, Archive, Star, Upload, Loader2, Link as LinkIcon, Inbox, ChevronLeft, Download, Link2, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjects, LinkedDocument, ProjectFile, ProjectNote, ScreenshotFile } from "@/contexts/ProjectsContext";
import { useHighlights, Highlight } from "@/contexts/HighlightsContext";
import { CreateDocumentDialog } from "@/components/projects/CreateDocumentDialog";
import { EditProjectDialog } from "@/components/projects/EditProjectDialog";
import { ProjectResourcesTab } from "@/components/projects/ProjectResourcesTab";
import { ProjectAutomationsTab } from "@/components/projects/ProjectAutomationsTab";
import { ProjectAutomationCreatePanel, type AutomationEditorValues } from "@/components/projects/ProjectAutomationCreatePanel";
import { DocumentEditor } from "@/components/projects/DocumentEditor";
import { AddFileDialog } from "@/components/projects/AddFileDialog";
import { DocumentViewerPanel } from "@/components/feed/DocumentViewerPanel";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";
import { NoteEditorPanel } from "@/components/projects/NoteEditorPanel";
import { HighlightEditorPanel } from "@/components/projects/HighlightEditorPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { InboxReviewPanel } from "@/components/projects/InboxReviewPanel";
import { PdfViewerPanel } from "@/components/projects/PdfViewerPanel";
import { Input } from "@/components/ui/input";
import { StandardTable, type ColumnDef } from "@/components/standard-table";
import type { ProjectDocument } from "@/contexts/ProjectsContext";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import { supabase } from "@/integrations/supabase/client";

const documentColumns: ColumnDef<ProjectDocument>[] = [
  {
    id: "title",
    header: "Document",
    hideHeaderOnCard: true,
    cell: (doc) => (
      <div className="flex items-center gap-3">
        <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-medium truncate">{doc.title}</p>
          <p className="text-xs text-muted-foreground">
            {doc.status === "draft" ? "Draft" : `${doc.wordCount} words`}
          </p>
        </div>
      </div>
    ),
  },
  {
    id: "updatedAt",
    header: "Updated",
    className: "text-right whitespace-nowrap",
    hideOnMobile: true,
    cell: (doc) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {formatDistanceToNow(new Date(doc.updatedAt), { addSuffix: true })}
      </span>
    ),
  },
];

function DocumentsTable({
  documents,
  searchQuery,
  onOpen,
}: {
  documents: ProjectDocument[];
  searchQuery: string;
  onOpen: (id: string) => void;
}) {
  return (
    <StandardTable
      data={documents}
      columns={documentColumns}
      keyField="id"
      onRowClick={(doc) => onOpen(doc.id)}
      emptyMessage={searchQuery ? "No matching documents" : "No documents yet"}
      emptyIcon={FileText}
      showViewToggle={false}
    />
  );
}

export default function ProjectDetailPage() {
  type LeftPanelTab = "assistant" | "automations";

  const MIN_CHAT_WIDTH = 320;
  const MAX_CHAT_WIDTH = 640;
  const DEFAULT_CHAT_WIDTH = 420;
  const MIN_RESOURCES_WIDTH = 280;
  const MAX_RESOURCES_WIDTH = 560;
  const DEFAULT_RESOURCES_WIDTH = 360;

  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    getProject,
    getProjectDocuments,
    deleteProject,
    addLinkedDocument,
    removeLinkedDocument,
    getProjectLinkedDocuments,
    addProjectLink,
    updateProjectLink,
    removeProjectLink,
    getProjectLinks,
    createNote,
    updateNote,
    deleteNote,
    getProjectNotes,
    uploadProjectFile,
    deleteProjectFile,
    downloadProjectFile,
    getProjectFiles,
    getProjectScreenshots,
    updateDocument,
    toggleProjectStar,
    createDocument,
  } = useProjects();
  const { getHighlightsForProject, updateHighlight, deleteHighlight, getAllTags } = useHighlights();

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isCreatingDocument, setIsCreatingDocument] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isAddFileDialogOpen, setIsAddFileDialogOpen] = useState(false);
  const [documentSearch, setDocumentSearch] = useState("");
  const [resourceSearch, setResourceSearch] = useState("");
  const [resourceTypeFilter, setResourceTypeFilter] = useState<"all" | "link" | "screenshot" | "highlight" | "note">("all");
  const [isCreatingAutomation, setIsCreatingAutomation] = useState(false);
  const [savedAutomations, setSavedAutomations] = useState<AutomationEditorValues[]>([]);
  const [activeAutomationDraft, setActiveAutomationDraft] = useState<AutomationEditorValues | undefined>(undefined);
  const [resourcesPage, setResourcesPage] = useState(1);
  const [openDocumentId, setOpenDocumentId] = useState<string | null>(null);
  const [documentView, setDocumentView] = useState<"default" | "inbox">("default");
  const [selectedInboxItem, setSelectedInboxItem] = useState<string | null>(null);
  const [resourceView, setResourceView] = useState<"default" | "inbox">("default");
  const [selectedResourceInboxItem, setSelectedResourceInboxItem] = useState<string | null>(null);
  const [resourceInboxItems, setResourceInboxItems] = useState<{
    id: string;
    title: string;
    summary: string;
    url: string;
    automationName: string;
    generatedAt: string;
    type: "link" | "citation";
  }[]>([]);
  const [inboxItems, setInboxItems] = useState<{
    id: string;
    title: string;
    summary: string;
    automationName: string;
    generatedAt: string;
    type: "document" | "resource";
    content?: string;
    resourceUrl?: string;
  }[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const savingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [openEmailPreview, setOpenEmailPreview] = useState<{
    title: string;
    to: string;
    subject: string;
    body: string;
  } | null>(null);
  const [openArchiveId, setOpenArchiveId] = useState<string | null>(null);
  const [openScreenshot, setOpenScreenshot] = useState<{ name: string; imageUrl: string } | null>(null);
  const [openNote, setOpenNote] = useState<ProjectNote | null>(null);
  const [openHighlight, setOpenHighlight] = useState<Highlight | null>(null);
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const [isResourceDropActive, setIsResourceDropActive] = useState(false);
  const [resourcesPanelDocId, setResourcesPanelDocId] = useState<string | null>(null);
  const [openPdfFile, setOpenPdfFile] = useState<ProjectFile | null>(null);

  const [isDocumentsPanelCollapsed, setIsDocumentsPanelCollapsed] = useState(false);

  // Left panel state
  const [leftPanelTab, setLeftPanelTab] = useState<LeftPanelTab>("assistant");
  const [isProjectChatCollapsed, setIsProjectChatCollapsed] = useState(false);
  const [chatWidth, setChatWidth] = useState(DEFAULT_CHAT_WIDTH);
  const [isResizingChat, setIsResizingChat] = useState(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Right panel (Resources) state
  const [isResourcesPanelCollapsed, setIsResourcesPanelCollapsed] = useState(false);
  const [resourcesWidth, setResourcesWidth] = useState(DEFAULT_RESOURCES_WIDTH);
  const [isResizingResources, setIsResizingResources] = useState(false);
  const resourcesPanelRef = useRef<HTMLDivElement>(null);

  const resourcesDragCounterRef = useRef(0);

  const clampChatWidth = useCallback((width: number) => {
    return Math.max(MIN_CHAT_WIDTH, Math.min(MAX_CHAT_WIDTH, width));
  }, []);

  const clampResourcesWidth = useCallback((width: number) => {
    return Math.max(MIN_RESOURCES_WIDTH, Math.min(MAX_RESOURCES_WIDTH, width));
  }, []);

  const handleStartResize = () => {
    setIsResizingChat(true);
  };

  const handleStartResourcesResize = () => {
    setIsResizingResources(true);
  };

  useEffect(() => {
    if (!isResizingChat) return;

    const handleMouseMove = (event: MouseEvent) => {
      if (!chatContainerRef.current) return;
      const containerRect = chatContainerRef.current.getBoundingClientRect();
      const nextWidth = event.clientX - containerRect.left;
      setChatWidth(clampChatWidth(nextWidth));
    };

    const handleMouseUp = () => {
      setIsResizingChat(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    document.body.classList.add("resizing");
    document.body.style.cursor = "col-resize";

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.classList.remove("resizing");
      document.body.style.cursor = "";
    };
  }, [clampChatWidth, isResizingChat]);

  useEffect(() => {
    if (!isResizingResources) return;

    const handleMouseMove = (event: MouseEvent) => {
      if (!resourcesPanelRef.current) return;
      const containerRect = resourcesPanelRef.current.getBoundingClientRect();
      const nextWidth = containerRect.right - event.clientX;
      setResourcesWidth(clampResourcesWidth(nextWidth));
    };

    const handleMouseUp = () => {
      setIsResizingResources(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    document.body.classList.add("resizing");
    document.body.style.cursor = "col-resize";

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.classList.remove("resizing");
      document.body.style.cursor = "";
    };
  }, [clampResourcesWidth, isResizingResources]);

  const handleOpenDocumentInNewTab = (docId: string) => {
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenEmailPreview(null);
    setOpenDocumentId(docId);
  };

  const handleOpenEmailPreviewInNewTab = (email: {
    title: string;
    to: string;
    subject: string;
    body: string;
  }) => {
    setOpenArchiveId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenDocumentId(null);
    setOpenEmailPreview(email);
  };

  const isNoteEditorOpen = openNote || isCreatingNote;

  const closePanels = () => {
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setOpenPdfFile(null);
    setIsCreatingNote(false);
    setResourcesPanelDocId(null);
  };

  const handleOpenLinkedDocInResourcesPanel = (docId: string) => {
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setResourcesPanelDocId(docId);
    ensureResourcesPanelOpen();
  };

  const ensureResourcesPanelOpen = () => {
    if (isResourcesPanelCollapsed) {
      setIsResourcesPanelCollapsed(false);
    }
  };

  const handleOpenDocument = (docId: string) => {
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenEmailPreview(null);
    setOpenDocumentId(docId);
  };

  const handleOpenArchive = (archiveId: string) => {
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setResourcesPanelDocId(null);
    setOpenArchiveId(archiveId);
    ensureResourcesPanelOpen();
  };

  const handleOpenScreenshot = (screenshot: ScreenshotFile) => {
    setOpenArchiveId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setResourcesPanelDocId(null);
    setOpenScreenshot({ name: screenshot.name, imageUrl: screenshot.publicUrl });
    ensureResourcesPanelOpen();
  };

  const handleOpenFileImage = async (file: ProjectFile) => {
    const { data, error } = await supabase.storage
      .from("project-files")
      .createSignedUrl(file.storagePath, 60 * 60);

    if (error || !data?.signedUrl) {
      toast.error("Unable to preview image");
      return;
    }

    setOpenArchiveId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setResourcesPanelDocId(null);
    setOpenScreenshot({ name: file.name, imageUrl: data.signedUrl });
    ensureResourcesPanelOpen();
  };

  const handleOpenNote = (note: ProjectNote) => {
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setResourcesPanelDocId(null);
    setOpenNote(note);
    ensureResourcesPanelOpen();
  };

  const handleOpenHighlight = (highlight: Highlight) => {
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenPdfFile(null);
    setIsCreatingNote(false);
    setResourcesPanelDocId(null);
    setOpenHighlight(highlight);
    ensureResourcesPanelOpen();
  };

  const handleOpenPdfFile = (file: ProjectFile) => {
    closePanels();
    setOpenPdfFile(file);
    ensureResourcesPanelOpen();
  };

  const handleSaveHighlight = async (updates: { note: string; color: Highlight['color']; tags: string[]; projectId: string | null }) => {
    if (openHighlight) {
      await updateHighlight(openHighlight.id, updates);
      setOpenHighlight({ ...openHighlight, ...updates });
    }
  };

  const handleDeleteHighlight = async (highlightId: string) => {
    await deleteHighlight(highlightId);
    if (openHighlight?.id === highlightId) {
      closePanels();
    }
  };

  const handleOpenHighlightSource = () => {
    if (!openHighlight) return;

    const isConversationHighlight = openHighlight.sourceType === 'conversation' ||
      openHighlight.documentId?.startsWith('conversation:') ||
      !!openHighlight.conversationId;

    if (isConversationHighlight) {
      const convId = openHighlight.conversationId || openHighlight.documentId?.replace('conversation:', '');
      if (convId) {
        navigate(`/chat?conversation=${convId}`);
      }
    } else {
      handleOpenDocument(openHighlight.documentId);
    }
  };

  const handleSaveNote = async (title: string, content: string) => {
    if (!projectId) return;

    if (isCreatingNote) {
      await createNote(projectId, title, content);
      toast.success("Note created");
    } else if (openNote) {
      await updateNote(openNote.id, { title, content });
      toast.success("Note saved");
    }
    closePanels();
  };

  const handleDeleteNote = async (noteId: string) => {
    await deleteNote(noteId);
    if (openNote?.id === noteId) {
      closePanels();
    }
    toast.success("Note deleted");
  };

  const project = projectId ? getProject(projectId) : undefined;
  const documents = projectId ? getProjectDocuments(projectId) : [];
  const linkedDocuments = projectId ? getProjectLinkedDocuments(projectId) : [];
  const projectLinks = projectId ? getProjectLinks(projectId) : [];
  const projectNotes = projectId ? getProjectNotes(projectId) : [];
  const projectFiles = projectId ? getProjectFiles(projectId) : [];
  const screenshots: ScreenshotFile[] = projectId ? getProjectScreenshots(projectId) : [];
  const realHighlights = projectId ? getHighlightsForProject(projectId) : [];
  const resourcesCount =
    projectFiles.length +
    linkedDocuments.length +
    projectLinks.length +
    screenshots.length +
    projectNotes.length +
    realHighlights.length;

  const projectHighlights: Highlight[] = realHighlights;

  const sortedDocuments = [...documents].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  const filteredDocuments = useMemo(() => {
    const normalizedQuery = documentSearch.trim().toLowerCase();
    if (!normalizedQuery) return sortedDocuments;

    return sortedDocuments.filter((doc) =>
      doc.title.toLowerCase().includes(normalizedQuery) ||
      doc.description.toLowerCase().includes(normalizedQuery) ||
      doc.content.toLowerCase().includes(normalizedQuery)
    );
  }, [documentSearch, sortedDocuments]);
  const openDocument = useMemo(
    () => (openDocumentId ? documents.find((doc) => doc.id === openDocumentId) : null),
    [documents, openDocumentId]
  );

  useEffect(() => {
    const requestedDocumentId = searchParams.get("openDocumentId");
    if (!requestedDocumentId) return;
    if (openDocumentId === requestedDocumentId) return;
    if (!documents.some((doc) => doc.id === requestedDocumentId)) return;
    handleOpenDocument(requestedDocumentId);
  }, [documents, openDocumentId, searchParams]);

  useEffect(() => {
    setResourcesPage(1);
  }, [resourceSearch, resourceTypeFilter]);

  if (!project) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="flex flex-col items-center justify-center h-96">
          <h2 className="text-xl font-semibold mb-2">Project not found</h2>
          <p className="text-muted-foreground mb-4">
            The project you're looking for doesn't exist.
          </p>
          <Button onClick={() => navigate("/projects")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Projects
          </Button>
        </div>
      </div>
    );
  }

  const handleDeleteProject = async () => {
    await deleteProject(project.id);
    navigate("/projects");
  };

  const handleFilesAdd = async (files: File[]) => {
    if (projectId) {
      for (const file of files) {
        await uploadProjectFile(projectId, file);
      }
    }
  };

  const handleResourcesDragEnter = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    resourcesDragCounterRef.current += 1;
    if (event.dataTransfer.types.includes("Files")) {
      setIsResourceDropActive(true);
    }
  };

  const handleResourcesDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    resourcesDragCounterRef.current -= 1;
    if (resourcesDragCounterRef.current <= 0) {
      resourcesDragCounterRef.current = 0;
      setIsResourceDropActive(false);
    }
  };

  const handleResourcesDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleResourcesDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    resourcesDragCounterRef.current = 0;
    setIsResourceDropActive(false);
    const droppedFiles = Array.from(event.dataTransfer.files || []);
    if (!droppedFiles.length) return;
    await handleFilesAdd(droppedFiles);
    toast.success(`Added ${droppedFiles.length} file${droppedFiles.length > 1 ? "s" : ""}`);
  };

  const handleFileRemove = async (fileId: string) => {
    await deleteProjectFile(fileId);
  };

  const handleUrlAdd = async (url: string, title: string): Promise<string> => {
    if (projectId) {
      const linkId = await addProjectLink(projectId, url, title);
      return linkId || '';
    }
    return '';
  };

  const handleUrlArchiveComplete = async (linkId: string, archiveId: string, title?: string) => {
    await updateProjectLink(linkId, { archiveId, archiveStatus: 'success' });
  };

  const handleUrlArchiveFailed = async (linkId: string) => {
    await updateProjectLink(linkId, { archiveStatus: 'failed' });
  };

  const handleLibraryDocumentAdd = (doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => {
    if (projectId) {
      addLinkedDocument(projectId, doc);
      toast.success("Document linked");
    }
  };

  const handleNewDocument = async () => {
    if (!projectId || isCreatingDocument) return;
    setIsCreatingDocument(true);
    try {
      const documentId = await createDocument(projectId, "Untitled", "");
      if (documentId) {
        handleOpenDocument(documentId);
      }
    } finally {
      setIsCreatingDocument(false);
    }
  };

  const handleCreateAutomationOpen = (automation?: AutomationEditorValues) => {
    setLeftPanelTab("automations");
    if (isProjectChatCollapsed) {
      setIsProjectChatCollapsed(false);
    }
    setActiveAutomationDraft(automation);
    setIsCreatingAutomation(true);
  };

  const handleSaveAutomation = (automation: AutomationEditorValues) => {
    const timestamp = new Date().toISOString();
    setSavedAutomations((current) => {
      const existingId = automation.id;
      if (existingId && current.some((item) => item.id === existingId)) {
        return current.map((item) =>
          item.id === existingId
            ? { ...automation, id: existingId, updatedAt: timestamp, status: automation.status || item.status || "in_queue" }
            : item
        );
      }

      return [{ ...automation, id: `automation-${Date.now()}`, updatedAt: timestamp, status: "in_queue" }, ...current];
    });
    setIsCreatingAutomation(false);
    setActiveAutomationDraft(undefined);
    toast.success("Automation saved");
  };

  const handleMarkAutomationDone = (automationId: string) => {
    setSavedAutomations((current) =>
      current.map((automation) =>
        automation.id === automationId ? { ...automation, status: "done" as const } : automation
      )
    );
  };

  const handleDeleteAutomation = () => {
    if (activeAutomationDraft?.id) {
      setSavedAutomations((current) => current.filter((a) => a.id !== activeAutomationDraft.id));
    }
    setIsCreatingAutomation(false);
    setActiveAutomationDraft(undefined);
    toast.success("Automation deleted");
  };

  const resourcesContent = (
    <div
      className="relative flex flex-col gap-4 h-full overflow-auto p-4"
      onDragEnter={handleResourcesDragEnter}
      onDragLeave={handleResourcesDragLeave}
      onDragOver={handleResourcesDragOver}
      onDrop={handleResourcesDrop}
    >
      {isResourceDropActive && (
        <div className="absolute inset-0 z-30 rounded-lg bg-zinc-800/95">
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-4 text-center">
            <Upload className="h-10 w-10 text-white" />
            <p className="text-sm text-white/90">Drop files to add to Resources</p>
            <div className="inline-flex items-center rounded-md border border-white/30 bg-white/10 px-4 py-2 text-sm font-medium text-white">
              Add
            </div>
          </div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Filter resources..."
            value={resourceSearch}
            onChange={(e) => setResourceSearch(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>
        <Select
          value={resourceTypeFilter}
          onValueChange={(value) =>
            setResourceTypeFilter(value as "all" | "link" | "screenshot" | "highlight" | "note")
          }
        >
          <SelectTrigger className="h-9 w-[110px] shrink-0 text-sm">
            <SelectValue placeholder="Filter type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="link">Links</SelectItem>
            <SelectItem value="screenshot">Images</SelectItem>
            <SelectItem value="highlight">Highlights</SelectItem>
            <SelectItem value="note">Notes</SelectItem>
          </SelectContent>
        </Select>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="default" className="h-9 w-9 shrink-0">
              <Plus className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setIsAddFileDialogOpen(true)}>
              <LinkIcon className="h-4 w-4 mr-2" />
              File or Link
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => {
              setOpenArchiveId(null);
              setOpenScreenshot(null);
              setOpenNote(null);
              setOpenHighlight(null);
              setResourcesPanelDocId(null);
              setIsCreatingNote(true);
              ensureResourcesPanelOpen();
            }}>
              <NotebookPen className="h-4 w-4 mr-2" />
              Note
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <ProjectResourcesTab
        files={projectFiles}
        screenshots={screenshots}
        linkedDocuments={linkedDocuments}
        projectLinks={projectLinks}
        notes={projectNotes}
        highlights={projectHighlights}
        searchQuery={resourceSearch}
        resourceTypeFilter={resourceTypeFilter}
        currentPage={resourcesPage}
        pageSize={10}
        onPageChange={setResourcesPage}
        onFileDownload={downloadProjectFile}
        onFileImageOpen={handleOpenFileImage}
        onFileRemove={handleFileRemove}
        onLinkedDocumentRemove={removeLinkedDocument}
        onLinkedDocumentView={handleOpenLinkedDocInResourcesPanel}
        onProjectLinkRemove={removeProjectLink}
        onArchiveView={handleOpenArchive}
        onScreenshotOpen={handleOpenScreenshot}
        onNoteOpen={handleOpenNote}
        onHighlightOpen={handleOpenHighlight}
        onNoteDelete={handleDeleteNote}
        onHighlightDelete={handleDeleteHighlight}
        onPdfFileOpen={handleOpenPdfFile}
      />
    </div>
  );

  const automationsContent = isCreatingAutomation ? (
    <ProjectAutomationCreatePanel
      initialValues={activeAutomationDraft}
      onSave={handleSaveAutomation}
      onDelete={handleDeleteAutomation}
      availableDocuments={documents.map((doc) => doc.title)}
    />
  ) : (
    <ProjectAutomationsTab
      automations={savedAutomations}
      onCreateAutomation={() => handleCreateAutomationOpen(undefined)}
      onOpenAutomation={handleCreateAutomationOpen}
      onMarkAutomationDone={handleMarkAutomationDone}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Page Header */}
      <div className={cn("relative shrink-0 border-b border-border group h-24 bg-background", project.coverImageUrl && "cursor-pointer")} onClick={() => project.coverImageUrl && setIsEditDialogOpen(true)}>
        {project.coverImageUrl && (
          <>
            <img
              src={project.coverImageUrl}
              alt={`${project.title} cover`}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-black/45 group-hover:bg-black/55 transition-colors" />
          </>
        )}

        <div className={cn("relative z-10 flex h-full items-center justify-between px-4 md:px-6", project.coverImageUrl && "text-white")}>
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => { e.stopPropagation(); navigate("/projects"); }}
              className={cn(project.coverImageUrl && "bg-black/40 text-white hover:bg-black/60 hover:text-white")}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="truncate text-xl font-semibold">{project.title}</h1>
          </div>

          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => toggleProjectStar(project.id)}
              className={cn(project.coverImageUrl && "bg-black/40 text-white hover:bg-black/60 hover:text-white")}
            >
              <Star className={cn("h-5 w-5", project.starred && "fill-yellow-400 text-yellow-400")} />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className={cn(project.coverImageUrl && "bg-black/40 text-white hover:bg-black/60 hover:text-white")}
                >
                  <MoreHorizontal className="h-5 w-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setIsEditDialogOpen(true)}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit Project
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => setIsDeleteDialogOpen(true)}
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete Project
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>

      {/* Three-column body */}
      <div className="flex flex-1 min-h-0" ref={chatContainerRef}>

        {/* Left panel — AI Assistant / Automations */}
        {!isProjectChatCollapsed ? (
          <div
            className="hidden lg:flex flex-col border-r border-border bg-background"
            style={isDocumentsPanelCollapsed ? { flex: 1 } : { width: `${chatWidth}px`, flexShrink: 0 }}
          >
            {/* Left panel tab bar */}
            <div className="shrink-0 border-b border-border flex h-[52px] items-center justify-between px-4">
              <div className="flex border border-border rounded-md overflow-hidden shrink-0">
                <button
                  onClick={() => setLeftPanelTab("assistant")}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors",
                    leftPanelTab === "assistant" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  AI Assistant
                </button>
                <button
                  onClick={() => setLeftPanelTab("automations")}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors border-l border-border",
                    leftPanelTab === "automations" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Automations
                </button>
              </div>
              <button
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setIsProjectChatCollapsed(true)}
              >
                close
              </button>
            </div>

            {/* Left panel content */}
            <div className="flex-1 min-h-0 overflow-hidden">
              {leftPanelTab === "assistant" ? (
                <ChatPanel isCollapsed={false} onToggle={() => setIsProjectChatCollapsed(true)} />
              ) : (
                <div className="h-full overflow-auto p-4">
                  {automationsContent}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex w-10 shrink-0 border-r border-border bg-background">
            <Button
              variant="ghost"
              className="h-full w-full rounded-none p-0 text-muted-foreground hover:text-foreground hover:bg-primary/10"
              onClick={() => setIsProjectChatCollapsed(false)}
            >
              <span className="-rotate-90 block text-xs font-medium whitespace-nowrap">
                {leftPanelTab === "assistant" ? "AI Assistant" : "Automations"}
              </span>
            </Button>
          </div>
        )}

        {/* Left resize handle */}
        {!isProjectChatCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat panel"
            className={cn(
              "hidden lg:flex w-1 shrink-0 cursor-col-resize bg-border/60 transition-colors",
              isResizingChat ? "bg-primary/60" : "hover:bg-primary/40"
            )}
            onMouseDown={handleStartResize}
          />
        )}

        {/* Center — Documents */}
        {!isDocumentsPanelCollapsed ? (
        <div className="flex flex-1 h-full min-w-0 flex-col">
          {/* Documents header */}
          <div className="shrink-0 border-b border-border flex h-[52px] items-center justify-between px-4">
            {openDocument ? (
              <button
                className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                onClick={() => setOpenDocumentId(null)}
              >
                <ChevronLeft className="h-3 w-3" />
                All Documents
              </button>
            ) : (
              <div className="flex border border-border rounded-md overflow-hidden shrink-0">
                <button
                  onClick={() => setDocumentView("default")}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors",
                    documentView === "default" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Documents
                  <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-semibold", documentView === "default" ? "bg-background" : "bg-muted")}>
                    {sortedDocuments.length}
                  </span>
                </button>
                <button
                  onClick={() => setDocumentView("inbox")}
                  className={cn(
                    "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors border-l border-border",
                    documentView === "inbox" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Inbox className="h-3.5 w-3.5" />
                  Inbox
                  {inboxItems.length > 0 && (
                    <span className="rounded-full bg-destructive text-destructive-foreground px-1.5 py-0.5 text-[10px] font-semibold">
                      {inboxItems.length}
                    </span>
                  )}
                </button>
              </div>
            )}
            <button
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setIsDocumentsPanelCollapsed(true)}
            >
              close
            </button>
          </div>

          {/* Documents content */}
          <div className={cn("flex-1 min-h-0", openDocument ? "overflow-hidden" : "overflow-auto")}>
            <div className={cn("w-full", openDocument ? "h-full" : "p-4 space-y-4")}>
              {openDocument ? (
                <DocumentEditor
                  document={openDocument}
                  isSaving={isSaving}
                  onClose={() => setOpenDocumentId(null)}
                  onContentChange={(content) => {
                    updateDocument(openDocument.id, { content, status: "complete" });
                    setIsSaving(true);
                    if (savingTimerRef.current) clearTimeout(savingTimerRef.current);
                    savingTimerRef.current = setTimeout(() => setIsSaving(false), 1500);
                  }}
                  onTitleChange={(title) => updateDocument(openDocument.id, { title })}
                  defaultProjectId={projectId}
                />
              ) : (
                <div className="mt-0">
                  {openEmailPreview ? (
                    <div className="flex h-full flex-col">
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <p className="truncate text-sm font-medium text-left">
                          {openEmailPreview.title}
                        </p>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => setOpenEmailPreview(null)}
                          aria-label="Close"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                      <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-background">
                        <div className="h-full overflow-auto p-4 md:p-5 space-y-4">
                          <div className="rounded-md border border-border bg-muted/20 p-3 space-y-1.5">
                            <p className="text-xs text-muted-foreground">To</p>
                            <p className="text-sm font-medium">{openEmailPreview.to}</p>
                            <p className="pt-2 text-xs text-muted-foreground">Subject</p>
                            <p className="text-sm font-medium">{openEmailPreview.subject}</p>
                          </div>
                          <div className="rounded-md border border-border bg-white p-3">
                            <p className="whitespace-pre-wrap text-sm leading-6">{openEmailPreview.body}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : openDocumentId ? (
                    <DocumentViewerPanel docId={openDocumentId} hideSaveAction defaultProjectId={projectId} />
                  ) : (
                    <>
                      <div className="flex items-center gap-2 mb-4">
                        <div className="relative flex-1">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            placeholder={documentView === "inbox" ? "Search inbox..." : "Search documents..."}
                            value={documentSearch}
                            onChange={(e) => setDocumentSearch(e.target.value)}
                            className="pl-9 h-9 text-sm"
                          />
                        </div>

                        {documentView === "default" && (
                          <Button size="sm" className="h-9 px-3 text-xs shrink-0" onClick={handleNewDocument} disabled={isCreatingDocument}>
                            {isCreatingDocument ? <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> : <Plus className="h-3.5 w-3.5 mr-1.5" />}
                            New Document
                          </Button>
                        )}
                      </div>

                      {documentView === "default" ? (
                        <DocumentsTable
                          documents={filteredDocuments}
                          searchQuery={documentSearch}
                          onOpen={handleOpenDocument}
                        />
                      ) : (
                        <InboxReviewPanel
                          items={inboxItems}
                          selectedItemId={selectedInboxItem}
                          searchQuery={documentSearch}
                          emptyDescription="AI-generated documents and resources will appear here when automations run."
                          onSelectItem={setSelectedInboxItem}
                          onDeselectItem={() => setSelectedInboxItem(null)}
                          onApprove={(id) => {
                            setInboxItems(prev => prev.filter(i => i.id !== id));
                            setSelectedInboxItem(null);
                            setDocumentView("default");
                          }}
                          onReject={(id) => {
                            setInboxItems(prev => prev.filter(i => i.id !== id));
                            setSelectedInboxItem(null);
                          }}
                        />
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        ) : (
          <div className="hidden lg:flex w-10 shrink-0 bg-background">
            <Button
              variant="ghost"
              className="h-full w-full rounded-none p-0 text-muted-foreground hover:text-foreground hover:bg-primary/10"
              onClick={() => setIsDocumentsPanelCollapsed(false)}
            >
              <span className="-rotate-90 block text-xs font-medium whitespace-nowrap">Documents</span>
            </Button>
          </div>
        )}

        {/* Right resize handle */}
        {!isResourcesPanelCollapsed && !(isProjectChatCollapsed && isDocumentsPanelCollapsed) && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize resources panel"
            className={cn(
              "hidden lg:flex w-1 shrink-0 cursor-col-resize bg-border/60 transition-colors",
              isResizingResources ? "bg-primary/60" : "hover:bg-primary/40"
            )}
            onMouseDown={handleStartResourcesResize}
          />
        )}

        {/* Right panel — Resources */}
        {!isResourcesPanelCollapsed ? (
          <div
            ref={resourcesPanelRef}
            className="hidden lg:flex flex-col border-l border-border bg-background"
            style={isProjectChatCollapsed && isDocumentsPanelCollapsed ? { flex: 1 } : { width: `${resourcesWidth}px`, flexShrink: 0 }}
          >
            <div className="shrink-0 border-b border-border flex h-[52px] items-center justify-between px-4">
              {resourcesPanelDocId || openArchiveId || openScreenshot || openPdfFile || isNoteEditorOpen || openHighlight || selectedResourceInboxItem ? (
                <button
                  className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                  onClick={() => { closePanels(); setSelectedResourceInboxItem(null); }}
                >
                  <ChevronLeft className="h-3 w-3" />
                  All Resources
                </button>
              ) : (
                <div className="flex border border-border rounded-md overflow-hidden shrink-0">
                  <button
                    onClick={() => setResourceView("default")}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors",
                      resourceView === "default" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <LinkIcon className="h-3.5 w-3.5" />
                    Resources
                  </button>
                  <button
                    onClick={() => setResourceView("inbox")}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors border-l border-border",
                      resourceView === "inbox" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <Inbox className="h-3.5 w-3.5" />
                    Inbox
                    {resourceInboxItems.length > 0 && (
                      <span className="rounded-full bg-destructive text-destructive-foreground px-1.5 py-0.5 text-[10px] font-semibold">
                        {resourceInboxItems.length}
                      </span>
                    )}
                  </button>
                </div>
              )}
              <button
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                onClick={() => setIsResourcesPanelCollapsed(true)}
              >
                close
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              {resourcesPanelDocId ? (
                <DocumentViewerPanel docId={resourcesPanelDocId} hideSaveAction defaultProjectId={projectId} />
              ) : openPdfFile ? (
                <PdfViewerPanel
                  file={openPdfFile}
                  defaultProjectId={projectId}
                  onDownload={() => downloadProjectFile(openPdfFile.id)}
                />
              ) : openHighlight ? (
                <HighlightEditorPanel
                  highlight={openHighlight}
                  existingTags={getAllTags()}
                  onSave={handleSaveHighlight}
                  onDelete={() => handleDeleteHighlight(openHighlight.id)}
                  onClose={closePanels}
                  hideProjectSelector={true}
                  hideHeader={true}
                />
              ) : openArchiveId ? (
                <ArchiveViewerPanel archiveId={openArchiveId} defaultProjectId={projectId} />
              ) : openScreenshot ? (
                <div className="flex flex-col h-full">
                  <div className="flex-1 min-h-0 overflow-auto px-4 py-3">
                    <p className="text-xs text-muted-foreground mb-3 truncate">{openScreenshot.name}</p>
                    <img
                      src={openScreenshot.imageUrl}
                      alt={openScreenshot.name}
                      className="w-full object-contain"
                    />
                  </div>
                  <div className="shrink-0 border-t border-border px-4 py-3 flex items-center justify-end gap-2">
                    <button
                      className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                      title="Copy link"
                      onClick={() => {
                        navigator.clipboard.writeText(openScreenshot.imageUrl);
                        toast.success("Link copied");
                      }}
                    >
                      <Link2 className="h-3.5 w-3.5" />
                    </button>
                    <a
                      href={openScreenshot.imageUrl}
                      download={openScreenshot.name}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  </div>
                </div>
              ) : isNoteEditorOpen ? (
                <NoteEditorPanel
                  note={openNote}
                  isNew={isCreatingNote}
                  onSave={handleSaveNote}
                  onClose={closePanels}
                />
              ) : resourceView === "inbox" ? (
                <div className="p-4 overflow-auto h-full">
                <InboxReviewPanel
                  items={resourceInboxItems}
                  selectedItemId={selectedResourceInboxItem}
                  emptyTitle="Resource inbox is empty"
                  emptyDescription="AI-found links, citations, and files will appear here for your review."
                  approveLabel="Add to resources?"
                  onSelectItem={setSelectedResourceInboxItem}
                  onDeselectItem={() => setSelectedResourceInboxItem(null)}
                  onApprove={(id) => {
                    setResourceInboxItems(prev => prev.filter(i => i.id !== id));
                    setSelectedResourceInboxItem(null);
                    setResourceView("default");
                  }}
                  onReject={(id) => {
                    setResourceInboxItems(prev => prev.filter(i => i.id !== id));
                    setSelectedResourceInboxItem(null);
                  }}
                />
                </div>
              ) : (
                resourcesContent
              )}
            </div>
          </div>
        ) : (
          <div className="hidden lg:flex w-10 shrink-0 border-l border-border bg-background">
            <Button
              variant="ghost"
              className="h-full w-full rounded-none p-0 text-muted-foreground hover:text-foreground hover:bg-primary/10"
              onClick={() => setIsResourcesPanelCollapsed(false)}
            >
              <span className="-rotate-90 block text-xs font-medium whitespace-nowrap">
                Resources{resourcesCount > 0 && ` (${resourcesCount})`}
              </span>
            </Button>
          </div>
        )}
      </div>

      {/* Dialogs */}
      <CreateDocumentDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        projectId={project.id}
      />
      <EditProjectDialog
        open={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        project={project}
      />
      <AddFileDialog
        open={isAddFileDialogOpen}
        onOpenChange={setIsAddFileDialogOpen}
        projectId={project.id}
        existingDocIds={linkedDocuments.map(d => d.docId)}
        onLibraryDocumentAdd={handleLibraryDocumentAdd}
        onUrlAdd={handleUrlAdd}
        onUrlArchiveComplete={handleUrlArchiveComplete}
        onUrlArchiveFailed={handleUrlArchiveFailed}
        onFilesAdd={handleFilesAdd}
      />
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Project</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{project.title}"? This will also delete
              all {documents.length} document{documents.length !== 1 ? "s" : ""} in this
              project. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteProject}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
