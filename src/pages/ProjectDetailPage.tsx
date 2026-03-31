import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus, FileText, MoreHorizontal, Pencil, Trash2, Search, X, Archive, Star, MessageCircle, Upload } from "lucide-react";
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
import { Tabs } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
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

export default function ProjectDetailPage() {
  type RightRailTabId = "documents" | "resources" | "automations";
  type UtilityTab = { id: string; type: RightRailTabId; title: string; locked?: boolean };

  const MIN_CHAT_WIDTH = 320;
  const MAX_CHAT_WIDTH = 640;
  const DEFAULT_CHAT_WIDTH = 420;
  const DEFAULT_RESOURCE_TAB_ID = "resources-default";
  const DEFAULT_AUTOMATION_TAB_ID = "automations-default";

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
  } = useProjects();
  const { getHighlightsForProject, updateHighlight, deleteHighlight, getAllTags } = useHighlights();

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isAddFileDialogOpen, setIsAddFileDialogOpen] = useState(false);
  const initialTabFromUrl = searchParams.get("tab");
  const defaultUtilityTabs: UtilityTab[] = [
    { id: DEFAULT_RESOURCE_TAB_ID, type: "resources", title: "Resources", locked: true },
    { id: DEFAULT_AUTOMATION_TAB_ID, type: "automations", title: "Automations", locked: true },
  ];
  const [activeTab, setActiveTab] = useState(
    initialTabFromUrl === "resources"
      ? DEFAULT_RESOURCE_TAB_ID
      : initialTabFromUrl === "automations"
        ? DEFAULT_AUTOMATION_TAB_ID
        : "documents"
  );
  const [documentSearch, setDocumentSearch] = useState("");
  const [resourceSearch, setResourceSearch] = useState("");
  const [resourceTypeFilter, setResourceTypeFilter] = useState<"all" | "link" | "screenshot" | "highlight" | "note">("all");
  const [openRightRailTabs, setOpenRightRailTabs] = useState<UtilityTab[]>(defaultUtilityTabs);
  const [isCreatingAutomation, setIsCreatingAutomation] = useState(false);
  const [savedAutomations, setSavedAutomations] = useState<AutomationEditorValues[]>([]);
  const [activeAutomationDraft, setActiveAutomationDraft] = useState<AutomationEditorValues | undefined>(undefined);
  const [resourcesPage, setResourcesPage] = useState(1);
  const [openDocumentId, setOpenDocumentId] = useState<string | null>(null);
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
  const [isEditingOpenDocumentTitle, setIsEditingOpenDocumentTitle] = useState(false);
  const [openDocumentTitleDraft, setOpenDocumentTitleDraft] = useState("");
  const [isResourceDropActive, setIsResourceDropActive] = useState(false);
  const [isProjectChatCollapsed, setIsProjectChatCollapsed] = useState(false);
  const [chatWidth, setChatWidth] = useState(DEFAULT_CHAT_WIDTH);
  const [isResizingChat, setIsResizingChat] = useState(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const resourcesDragCounterRef = useRef(0);

  const clampChatWidth = useCallback((width: number) => {
    return Math.max(MIN_CHAT_WIDTH, Math.min(MAX_CHAT_WIDTH, width));
  }, []);

  const handleStartResize = () => {
    setIsResizingChat(true);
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
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
  }, [clampChatWidth, isResizingChat]);

  const addRightRailTab = (tabId: "documents" | "resources") => {
    const nextId = `${tabId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setOpenRightRailTabs((current) => {
      const existingCount = current.filter((tab) => tab.type === tabId).length;
      const nextNumber = tabId === "documents" ? existingCount + 2 : existingCount + 1;
      const tabTitle = tabId === "resources" ? `Resources ${nextNumber}` : `Documents ${nextNumber}`;
      return [...current, { id: nextId, type: tabId, title: tabTitle }];
    });
    setActiveTab(nextId);
  };

  const handleOpenDocumentInNewTab = (docId: string) => {
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenEmailPreview(null);
    setOpenDocumentId(docId);

    const nextId = `documents-${Date.now()}`;
    setOpenRightRailTabs((current) => {
      const existingCount = current.filter((tab) => tab.type === "documents").length;
      const tabTitle = `Documents ${existingCount + 2}`;
      return [...current, { id: nextId, type: "documents", title: tabTitle }];
    });
    setActiveTab(nextId);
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

    const nextId = `documents-${Date.now()}`;
    setOpenRightRailTabs((current) => {
      const existingCount = current.filter((tab) => tab.type === "documents").length;
      const tabTitle = `Documents ${existingCount + 2}`;
      return [...current, { id: nextId, type: "documents", title: tabTitle }];
    });
    setActiveTab(nextId);
  };

  const removeRightRailTab = (tabId: string) => {
    setOpenRightRailTabs((current) => {
      const tabToRemove = current.find((tab) => tab.id === tabId);
      if (!tabToRemove || tabToRemove.locked) {
        return current;
      }
      const nextTabs = current.filter((tab) => tab.id !== tabId);
      if (activeTab === tabId) {
        setActiveTab(nextTabs[0]?.id ?? "documents");
      }
      return nextTabs;
    });
  };

  const isNoteEditorOpen = openNote || isCreatingNote;

  const closePanels = () => {
    setOpenDocumentId(null);
    setOpenEmailPreview(null);
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
  };

  const handleOpenDocument = (docId: string) => {
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenEmailPreview(null);
    setOpenDocumentId(docId);
    setActiveTab("documents");
  };

  const handleOpenArchive = (archiveId: string) => {
    setOpenDocumentId(null);
    setOpenEmailPreview(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenArchiveId(archiveId);
    if (activeUtilityTab) {
      setActiveTab(activeUtilityTab.id);
    }
  };

  const handleOpenScreenshot = (screenshot: ScreenshotFile) => {
    setOpenDocumentId(null);
    setOpenEmailPreview(null);
    setOpenArchiveId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenScreenshot({ name: screenshot.name, imageUrl: screenshot.publicUrl });
    if (activeUtilityTab) {
      setActiveTab(activeUtilityTab.id);
    }
  };

  const handleOpenFileImage = async (file: ProjectFile) => {
    const { data, error } = await supabase.storage
      .from("project-files")
      .createSignedUrl(file.storagePath, 60 * 60);

    if (error || !data?.signedUrl) {
      toast.error("Unable to preview image");
      return;
    }

    setOpenDocumentId(null);
    setOpenEmailPreview(null);
    setOpenArchiveId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenScreenshot({ name: file.name, imageUrl: data.signedUrl });
    if (activeUtilityTab) {
      setActiveTab(activeUtilityTab.id);
    }
  };

  const handleOpenNote = (note: ProjectNote) => {
    setOpenDocumentId(null);
    setOpenEmailPreview(null);
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenNote(note);
    if (activeUtilityTab) {
      setActiveTab(activeUtilityTab.id);
    }
  };

  const handleOpenHighlight = (highlight: Highlight) => {
    setOpenDocumentId(null);
    setOpenEmailPreview(null);
    setOpenArchiveId(null);
    setOpenScreenshot(null);
    setOpenNote(null);
    setIsCreatingNote(false);
    setOpenHighlight(highlight);
    if (activeUtilityTab) {
      setActiveTab(activeUtilityTab.id);
    }
  };

  const handleSaveHighlight = async (updates: { note: string; color: Highlight['color']; tags: string[]; projectId: string | null }) => {
    if (openHighlight) {
      await updateHighlight(openHighlight.id, updates);
      // Update local state to reflect changes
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

  // Use only real highlights from the database
  const projectHighlights: Highlight[] = realHighlights;

  // Sort documents by most recently updated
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
    if (openDocument) {
      setOpenDocumentTitleDraft(openDocument.title);
      setIsEditingOpenDocumentTitle(false);
    } else {
      setOpenDocumentTitleDraft("");
      setIsEditingOpenDocumentTitle(false);
    }
  }, [openDocument]);

  const handleSaveOpenDocumentTitle = async () => {
    if (!openDocument) return;
    const trimmedTitle = openDocumentTitleDraft.trim();
    if (!trimmedTitle || trimmedTitle === openDocument.title) {
      setOpenDocumentTitleDraft(openDocument.title);
      setIsEditingOpenDocumentTitle(false);
      return;
    }

    await updateDocument(openDocument.id, { title: trimmedTitle });
    setOpenDocumentTitleDraft(trimmedTitle);
    setIsEditingOpenDocumentTitle(false);
    toast.success("Document title updated");
  };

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

  const handleCreateAutomationOpen = (automation?: AutomationEditorValues) => {
    setActiveTab(DEFAULT_AUTOMATION_TAB_ID);
    setActiveAutomationDraft(automation);
    setIsCreatingAutomation(true);
  };

  const handleCreateAutomationBack = () => {
    setIsCreatingAutomation(false);
    setActiveAutomationDraft(undefined);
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
    setSavedAutomations((current) => current.filter((automation) => automation.id !== automationId));
  };

  const activeUtilityTab = openRightRailTabs.find((tab) => tab.id === activeTab);
  const activeUtilityTabType = activeUtilityTab?.type;
  const showDocumentsContent = activeTab === "documents" || activeUtilityTabType === "documents";

  const resourcesContent = (
    <div
      className="relative flex h-full min-h-full flex-col gap-4"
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
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="relative w-full sm:w-52">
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
            <SelectTrigger className="h-9 w-[130px] text-sm">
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
        </div>
        <Button size="sm" className="h-7 px-2.5 text-xs shrink-0" onClick={() => setIsAddFileDialogOpen(true)}>
          <Plus className="h-3.5 w-3.5 mr-1.5" />
          Add File
        </Button>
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
        onLinkedDocumentView={handleOpenDocument}
        onProjectLinkRemove={removeProjectLink}
        onArchiveView={handleOpenArchive}
        onScreenshotOpen={handleOpenScreenshot}
        onNoteOpen={handleOpenNote}
        onHighlightOpen={handleOpenHighlight}
        onNoteDelete={handleDeleteNote}
        onHighlightDelete={handleDeleteHighlight}
      />
    </div>
  );

  const automationsContent = isCreatingAutomation ? (
    <ProjectAutomationCreatePanel
      initialValues={activeAutomationDraft}
      onBack={handleCreateAutomationBack}
      onSave={handleSaveAutomation}
      availableDocuments={documents.map((doc) => doc.title)}
    />
  ) : (
    <ProjectAutomationsTab
      automations={savedAutomations}
      onCreateAutomation={() => handleCreateAutomationOpen(undefined)}
      onOpenAutomation={handleCreateAutomationOpen}
      onMarkAutomationDone={handleMarkAutomationDone}
      onViewReadyReviewDocument={() => {
        if (documents[0]?.id) {
          handleOpenDocumentInNewTab(documents[0].id);
          return;
        }
        toast.error("No document available yet");
      }}
      onViewReadyReviewEmail={() =>
        handleOpenEmailPreviewInNewTab({
          title: "Policy Update Digest Email",
          to: "research-team@mackinac.org",
          subject: "Policy Update Digest",
          body:
            "Hi team,\n\nHere is a quick digest of the latest policy updates generated by automation.\n\n- New legislative movement in committee\n- Proposed rule adjustments to monitor\n- Priority follow-up items for this week\n\nBest,\nAutomation",
        })
      }
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={cn("relative shrink-0 border-b border-border", project.coverImageUrl ? "h-24" : "bg-background")}>
        {project.coverImageUrl && (
          <>
            <img
              src={project.coverImageUrl}
              alt={`${project.title} cover`}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-black/45" />
          </>
        )}

        <div className={cn("relative z-10 flex h-full items-center justify-between px-4 md:px-6", project.coverImageUrl && "text-white")}>
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/projects")}
              className={cn(project.coverImageUrl && "bg-black/40 text-white hover:bg-black/60 hover:text-white")}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 className="truncate text-xl font-semibold">{project.title}</h1>
          </div>

          <div className="flex items-center gap-2">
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

      <div className="flex flex-1 min-h-0" ref={chatContainerRef}>
        {!isProjectChatCollapsed && (
          <div className="hidden lg:flex shrink-0 border-r border-border bg-background" style={{ width: `${chatWidth}px` }}>
            <ChatPanel
              isCollapsed={false}
              onToggle={() => {
                setIsProjectChatCollapsed((prev) => !prev);
              }}
            />
          </div>
        )}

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

        <div className="flex flex-1 h-full min-w-0">
          {/* Main Content Panel */}
          <div className="transition-all duration-300 w-full min-w-0">
            <Tabs value={activeTab} onValueChange={setActiveTab} className="flex h-full flex-col">
                {!isCreatingAutomation && (
                  <div className="shrink-0 border-b border-border">
                    <div className="flex h-[52px] items-end px-4">
                      <div className="flex items-end gap-1 h-full">
                        {isProjectChatCollapsed && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => setIsProjectChatCollapsed(false)}
                            title="Show AI assistant"
                            aria-label="Show AI assistant"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </Button>
                        )}
                        <button
                          onClick={() => setActiveTab("documents")}
                          className={cn(
                            "h-9 px-3 rounded-t-md border border-b-0 text-sm font-medium transition-colors",
                            activeTab === "documents"
                              ? "border-border bg-background text-foreground"
                              : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/60"
                          )}
                        >
                          Documents
                        </button>
                        {openRightRailTabs.map((tab) => {
                          const isTabActive = activeTab === tab.id;

                          return (
                            <button
                              key={tab.id}
                              onClick={() => setActiveTab(tab.id)}
                              className={cn(
                                "h-9 px-3 rounded-t-md border border-b-0 flex items-center gap-1.5 text-sm font-medium transition-colors",
                                isTabActive
                                  ? "border-border bg-background text-foreground"
                                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/60"
                              )}
                            >
                              {tab.title}
                              {!tab.locked && (
                                <span
                                  role="button"
                                  className="rounded p-0.5 hover:bg-muted/70"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    removeRightRailTab(tab.id);
                                  }}
                                  aria-label={`Remove ${tab.title}`}
                                >
                                  <X className="h-3 w-3" />
                                </span>
                              )}
                            </button>
                          );
                        })}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md mb-0.5" title="Add tab">
                              <Plus className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem onClick={() => addRightRailTab("documents")}>
                              Documents
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => addRightRailTab("resources")}>
                              Resources
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex-1 overflow-auto">
                  <div
                    className={cn(
                      "w-full",
                      isCreatingAutomation && activeUtilityTabType === "automations"
                        ? "px-4 py-3 md:px-6 md:py-4"
                        : activeUtilityTabType === "resources"
                          ? "p-6 h-full"
                          : "p-6 space-y-6"
                    )}
                  >
                    {showDocumentsContent && (
                    <div className="mt-0">
                      {openDocumentId || openEmailPreview ? (
                        <div className="flex h-full flex-col">
                          <div className="mb-4 flex items-center justify-between gap-3">
                            <div className="min-w-0 flex items-center gap-2">
                              {openEmailPreview ? (
                                <p className="truncate text-sm font-medium text-left">
                                  {openEmailPreview.title}
                                </p>
                              ) : isEditingOpenDocumentTitle ? (
                                <Input
                                  value={openDocumentTitleDraft}
                                  onChange={(event) => setOpenDocumentTitleDraft(event.target.value)}
                                  onBlur={handleSaveOpenDocumentTitle}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                      event.preventDefault();
                                      void handleSaveOpenDocumentTitle();
                                    } else if (event.key === "Escape") {
                                      setOpenDocumentTitleDraft(openDocument?.title ?? "");
                                      setIsEditingOpenDocumentTitle(false);
                                    }
                                  }}
                                  className="h-8 w-64"
                                  autoFocus
                                />
                              ) : (
                                <button
                                  onClick={() => setIsEditingOpenDocumentTitle(true)}
                                  className="truncate text-sm font-medium text-left hover:text-primary transition-colors"
                                  title="Click to edit title"
                                >
                                  {openDocument?.title || "Document"}
                                </button>
                              )}
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => {
                                setOpenDocumentId(null);
                                setOpenEmailPreview(null);
                              }}
                              aria-label="Close document"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                          <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-background">
                            {openEmailPreview ? (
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
                            ) : openDocument ? (
                              <DocumentEditor
                                document={openDocument}
                                onContentChange={(content) =>
                                  updateDocument(openDocument.id, { content, status: "complete" })
                                }
                              />
                            ) : (
                              <DocumentViewerPanel docId={openDocumentId} hideSaveAction />
                            )}
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between mb-4">
                            <div className="relative w-64">
                              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                              <Input
                                placeholder="Search documents..."
                                value={documentSearch}
                                onChange={(e) => setDocumentSearch(e.target.value)}
                                className="pl-9 h-9 text-sm"
                              />
                            </div>
                            <Button size="sm" className="h-7 px-2.5 text-xs" onClick={() => setIsCreateDialogOpen(true)}>
                              <Plus className="h-3.5 w-3.5 mr-1.5" />
                              New Document
                            </Button>
                          </div>

                          {filteredDocuments.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
                              <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                              <h3 className="text-base font-medium text-foreground mb-2">
                                {documentSearch ? "No matching documents" : "No documents yet"}
                              </h3>
                              <p className="text-sm text-muted-foreground text-center max-w-sm">
                                {documentSearch
                                  ? "Try another search term."
                                  : "Create your first document to start writing."}
                              </p>
                            </div>
                          ) : (
                            <div className="rounded-lg border border-border bg-white overflow-hidden">
                              {filteredDocuments.map((doc, index) => (
                                <button
                                  key={doc.id}
                                  onClick={() => handleOpenDocument(doc.id)}
                                  className={cn(
                                    "w-full bg-white text-left flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/20",
                                    index < filteredDocuments.length - 1 && "border-b border-border"
                                  )}
                                >
                                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium truncate">{doc.title}</p>
                                    <p className="text-xs text-muted-foreground truncate">
                                      {doc.status === "draft" ? "Draft" : `${doc.wordCount} words`}
                                    </p>
                                  </div>
                                  <span className="hidden sm:inline text-xs text-muted-foreground shrink-0">
                                    {formatDistanceToNow(new Date(doc.updatedAt), { addSuffix: true })}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                    )}
                    {activeUtilityTabType === "resources" && (
                      <div className="mt-0 h-full">
                        {openHighlight ? (
                          <div className="rounded-md border border-border overflow-hidden bg-white">
                            <HighlightEditorPanel
                              highlight={openHighlight}
                              existingTags={getAllTags()}
                              onSave={handleSaveHighlight}
                              onDelete={() => handleDeleteHighlight(openHighlight.id)}
                              onOpenSource={handleOpenHighlightSource}
                              onClose={closePanels}
                              hideProjectSelector={true}
                            />
                          </div>
                        ) : openArchiveId ? (
                          <div className="flex h-[70vh] flex-col rounded-md border border-border overflow-hidden bg-white">
                            <div className="flex items-center justify-between p-3 border-b border-border bg-muted/30">
                              <div className="flex items-center gap-2">
                                <Archive className="h-4 w-4 text-muted-foreground" />
                                <span className="text-sm font-medium">Archived Content</span>
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={closePanels}
                                aria-label="Close archived content"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                            <div className="min-h-0 flex-1 overflow-hidden">
                              <ArchiveViewerPanel archiveId={openArchiveId} />
                            </div>
                          </div>
                        ) : openScreenshot ? (
                          <div className="flex h-[70vh] flex-col rounded-md border border-border overflow-hidden bg-white">
                            <div className="flex items-center justify-between p-3 border-b border-border bg-muted/30">
                              <span className="text-sm font-medium truncate">{openScreenshot.name}</span>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7"
                                onClick={closePanels}
                                aria-label="Close image preview"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                            <div className="min-h-0 flex-1 overflow-auto bg-white">
                              <img
                                src={openScreenshot.imageUrl}
                                alt={openScreenshot.name}
                                className="h-full w-full object-contain p-3"
                              />
                            </div>
                          </div>
                        ) : isNoteEditorOpen ? (
                          <div className="h-[70vh] overflow-hidden rounded-md border border-border bg-white">
                            <NoteEditorPanel
                              note={openNote}
                              isNew={isCreatingNote}
                              onSave={handleSaveNote}
                              onClose={closePanels}
                            />
                          </div>
                        ) : (
                          resourcesContent
                        )}
                      </div>
                    )}
                    {activeUtilityTabType === "automations" && (
                      <div className="mt-0">{automationsContent}</div>
                    )}
                  </div>
                </div>
            </Tabs>

              {/* Create Document Dialog */}
              <CreateDocumentDialog
                open={isCreateDialogOpen}
                onOpenChange={setIsCreateDialogOpen}
                projectId={project.id}
              />

              {/* Edit Project Dialog */}
              <EditProjectDialog
                open={isEditDialogOpen}
                onOpenChange={setIsEditDialogOpen}
                project={project}
              />

              {/* Add File Dialog */}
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

              {/* Delete Confirmation Dialog */}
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
        </div>
      </div>

    </div>
  );
}
