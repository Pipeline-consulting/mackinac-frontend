import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus, FileText, MoreHorizontal, Pencil, Trash2, Search, Archive, ArchiveRestore, Star, Upload, Loader2, Link as LinkIcon, NotebookPen, FolderClosed, Users, Sparkles, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useProjects, LinkedDocument, ProjectFile, ProjectNote, ScreenshotFile } from "@/contexts/ProjectsContext";
import { useHighlights, Highlight } from "@/contexts/HighlightsContext";
import { CreateDocumentDialog } from "@/components/projects/CreateDocumentDialog";
import { EditProjectDialog } from "@/components/projects/EditProjectDialog";
import { ShareProjectDialog } from "@/components/projects/ShareProjectDialog";
import { ProjectResourcesTab } from "@/components/projects/ProjectResourcesTab";
import { ProjectAutomationsTab, type AutomationRun, type RecurringAutomation } from "@/components/projects/ProjectAutomationsTab";
import { ProjectAutomationCreatePanel } from "@/components/projects/ProjectAutomationCreatePanel";
import { AutomationCreateForm } from "@/components/projects/AutomationCreateForm";
import { RecurringEditPanel } from "@/components/projects/RecurringEditPanel";
import { AddFileDialog, type TabType as AddFileTab } from "@/components/projects/AddFileDialog";
import { ChatPanel } from "@/components/ChatPanel";
import { ProjectAskJack } from "@/components/projects/ProjectAskJack";
import { useNewUI } from "@/hooks/useNewUI";
import { ResourceTabBar } from "@/components/projects/ResourceTabBar";
import { ResourceTabContent } from "@/components/projects/ResourceTabContent";
import { useResourceTabs } from "@/hooks/useResourceTabs";
import { useResourceSync } from "@/hooks/useResourceSync";
import { Input } from "@/components/ui/input";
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
import { DeleteProjectDialog } from "@/components/projects/DeleteProjectDialog";
import { useProjectArchives } from "@/hooks/useProjectArchives";
import { toast } from "sonner";
import { downloadProjectForZotero } from "@/lib/zoteroExport";
import { formatDistanceToNow } from "date-fns";
import { supabase } from "@/integrations/supabase/client";
import { tasksApi, type TaskRecord, type TaskOutcomeRecord, isTaskInFlight } from "@/lib/tasksApi";
import { useAuth } from "@/contexts/AuthContext";
import { useProjectMembers } from "@/hooks/useProjectMembers";


export default function ProjectDetailPage() {
  type LeftPanelTab = "assistant" | "automations";

  const MIN_CHAT_WIDTH = 320;
  const MAX_CHAT_WIDTH = 640;
  const DEFAULT_CHAT_WIDTH = 360;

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
    deleteDocument,
    getDocument,
    applyRemoteDocumentUpdate,
    syncProjectResources,
  } = useProjects();
  const { getHighlightsForProject, updateHighlight, deleteHighlight, getAllTags, syncHighlightsForProject } = useHighlights();
  const { user } = useAuth();

  // Sync resources saved elsewhere (browser extension, another tab) on
  // mount and whenever this tab regains focus, so they appear without a
  // page reload.
  useResourceSync(projectId, syncProjectResources);
  useResourceSync(projectId, syncHighlightsForProject);

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isCreatingDocument, setIsCreatingDocument] = useState(false);
  const [isExportingLinks, setIsExportingLinks] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const archives = useProjectArchives();
  const [isAddFileDialogOpen, setIsAddFileDialogOpen] = useState(false);
  const [addFileDefaultTab, setAddFileDefaultTab] = useState<AddFileTab>('library');
  const [resourceSearch, setResourceSearch] = useState("");
  const [resourceTypeFilter, setResourceTypeFilter] = useState<"all" | "document" | "link" | "screenshot" | "highlight" | "note">("all");
  const [isCreatingAutomation, setIsCreatingAutomation] = useState(false);
  const TASKS_PAGE_SIZE = 25;
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [totalTasks, setTotalTasks] = useState(0);
  const [tasksPage, setTasksPage] = useState(0);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);
  const [isPagingTasks, setIsPagingTasks] = useState(false);
  const [loadingOutcomeForTaskId, setLoadingOutcomeForTaskId] = useState<string | null>(null);
  const [outcomesByTaskId, setOutcomesByTaskId] = useState<Record<string, TaskOutcomeRecord | undefined>>({});
  const [rejectedResourceIds, setRejectedResourceIds] = useState<Record<string, Set<string>>>({});
  const [approvedResourceIds, setApprovedResourceIds] = useState<Record<string, Set<string>>>({});
  const [activeRunId, setActiveRunId] = useState<string | undefined>(undefined);
  const [activeRecurring, setActiveRecurring] = useState<RecurringAutomation | undefined>(undefined);
  const [modifySourceTaskId, setModifySourceTaskId] = useState<string | undefined>(undefined);

  const buildFoundResources = useCallback(
    (taskId: string, outcome: TaskOutcomeRecord | undefined): AutomationRun["foundResources"] => {
      if (!outcome || !outcome.resources_payload) return [];
      const approved = approvedResourceIds[taskId] ?? new Set<string>();
      const rejected = rejectedResourceIds[taskId] ?? new Set<string>();
      return outcome.resources_payload.map((resource, index) => {
        const id = `${outcome.id}:${index}`;
        const status: "pending" | "approved" | "rejected" = approved.has(id)
          ? "approved"
          : rejected.has(id)
          ? "rejected"
          : "pending";
        return {
          id,
          url: resource.url || "",
          title: resource.title || resource.url || "Resource",
          description: resource.description,
          status,
          archiveId: resource.archiveId,
          archiveStatus: resource.archiveStatus,
        };
      });
    },
    [approvedResourceIds, rejectedResourceIds]
  );

  const automationRuns = useMemo<AutomationRun[]>(() => {
    return tasks
      .filter((task) => !task.is_recurring)
      .map((task) => {
        const outcome = outcomesByTaskId[task.id];
        return {
          id: task.id,
          name: task.name,
          prompt: task.prompt,
          type: task.type,
          createdAt: task.created_at,
          status: task.status,
          summary: outcome?.summary,
          outcomeId: outcome?.id,
          outcomeStatus: outcome?.status,
          documentContent: outcome?.document_payload?.content,
          outcomeDocumentTitle: outcome?.document_payload?.title,
          foundResources: buildFoundResources(task.id, outcome),
          citations: outcome?.citations || [],
        };
      });
  }, [tasks, outcomesByTaskId, buildFoundResources]);

  const recurringAutomations = useMemo<RecurringAutomation[]>(() => {
    return tasks
      .filter((task) => task.is_recurring && task.recurrence)
      .map((task) => ({
        id: task.id,
        name: task.name,
        prompt: task.prompt,
        type: task.type,
        period: task.recurrence as "daily" | "weekly" | "monthly",
        nextRunAt: task.next_run_at,
      }));
  }, [tasks]);

  const activeAutomationRun = useMemo(
    () => automationRuns.find((r) => r.id === activeRunId),
    [automationRuns, activeRunId]
  );
  const modifySourceTask = useMemo(
    () => tasks.find((task) => task.id === modifySourceTaskId && !task.is_recurring),
    [tasks, modifySourceTaskId]
  );
  const [isSaving, setIsSaving] = useState(false);
  const savingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The save of the editor's last change. The new project chat waits for it,
  // because JACK reads the saved document, not the text in the browser.
  const pendingSaveRef = useRef<Promise<unknown> | undefined>(undefined);
  // Testers of the new UI get the project chat on the Ask JACK agent (PIP-1674).
  const { enabled: newProjectChat } = useNewUI();
  const [isResourceDropActive, setIsResourceDropActive] = useState(false);
  const [newFolderTrigger, setNewFolderTrigger] = useState(0);

  const {
    tabs,
    activeTabId,
    activeTab,
    openTab,
    closeTab,
    reorderTabs,
    updateTabTitle,
    setActiveTab,
  } = useResourceTabs();

  // Assistant context derived from whichever document tab is currently open.
  // Versions are already loaded eagerly in ProjectsContext, so we just map them
  // for the ChatPanel dropdown — no extra network fetch.
  const activeDocumentForAssistant = useMemo(() => {
    if (activeTab?.type !== "document" || !activeTab.documentId) return null;
    const doc = getDocument(activeTab.documentId);
    if (!doc) return null;
    return doc;
  }, [activeTab, getDocument]);

  const openedDocumentForChat = useMemo(() => {
    if (!activeDocumentForAssistant) return null;
    return {
      id: activeDocumentForAssistant.id,
      title: activeDocumentForAssistant.title,
      content: activeDocumentForAssistant.content || "",
    };
  }, [activeDocumentForAssistant]);

  const openedDocumentVersions = useMemo(() => {
    if (!activeDocumentForAssistant) return [];
    const { versions, currentVersionIndex } = activeDocumentForAssistant;
    return versions.map((v, idx) => ({
      id: v.id,
      version_number: v.versionNumber,
      change_description: v.changeDescription || null,
      created_at: v.createdAt,
      is_current: idx === currentVersionIndex,
    }));
  }, [activeDocumentForAssistant]);

  // Left panel state
  const [leftPanelTab, setLeftPanelTab] = useState<LeftPanelTab>("assistant");
  const [isProjectChatCollapsed, setIsProjectChatCollapsed] = useState(false);
  const [chatWidth, setChatWidth] = useState(DEFAULT_CHAT_WIDTH);
  const [isResizingChat, setIsResizingChat] = useState(false);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatPanelRef = useRef<HTMLDivElement>(null);
  const pendingChatWidthRef = useRef(chatWidth);
  const resizeFrameRef = useRef<number | null>(null);

  // Right panel (Resources) state
  const resourcesPanelRef = useRef<HTMLDivElement>(null);

  const resourcesDragCounterRef = useRef(0);

  const clampChatWidth = useCallback((width: number) => {
    return Math.max(MIN_CHAT_WIDTH, Math.min(MAX_CHAT_WIDTH, width));
  }, []);

  // Fetch a specific page of tasks. Outcomes are NOT prefetched — they're
  // loaded on-demand when the user opens a task (see handleOpenAutomationRun).
  const refreshTasks = useCallback(
    async (targetPage: number = tasksPage) => {
      if (!projectId) return;
      try {
        const res = await tasksApi.listTasks(projectId, {
          limit: TASKS_PAGE_SIZE,
          offset: targetPage * TASKS_PAGE_SIZE,
        });

        // Detect tasks whose status changed since the previous snapshot so we
        // can invalidate their outcome cache. This is critical: without it, a
        // task opened while still "running" caches `undefined` for its outcome
        // and never refetches after it completes — the user would see
        // "No document generated yet" even though the outcome exists.
        setTasks((prev) => {
          const prevById = new Map(prev.map((t) => [t.id, t]));
          const changedIds: string[] = [];
          for (const task of res.tasks) {
            const prior = prevById.get(task.id);
            if (prior && prior.status !== task.status) {
              changedIds.push(task.id);
            }
          }
          if (changedIds.length > 0) {
            setOutcomesByTaskId((cache) => {
              let next = cache;
              for (const id of changedIds) {
                if (id in next) {
                  if (next === cache) next = { ...cache };
                  delete next[id];
                }
              }
              return next;
            });
          }
          return res.tasks;
        });
        setTotalTasks(res.total_count);
      } catch (error) {
        console.error("Failed to load project tasks", error);
        toast.error("Unable to load tasks");
      } finally {
        setIsLoadingTasks(false);
        setIsPagingTasks(false);
      }
    },
    [projectId, tasksPage]
  );

  useEffect(() => {
    if (!projectId) return;
    setIsLoadingTasks(true);
    setTasksPage(0);
    void refreshTasks(0);
    // Intentionally exclude refreshTasks so project switches reset cleanly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  // When the user clicks a page number, fetch that page.
  useEffect(() => {
    if (!projectId) return;
    if (isLoadingTasks) return; // initial effect already handled page 0
    setIsPagingTasks(true);
    void refreshTasks(tasksPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasksPage]);

  // Poll every 4s whenever the currently-visible page has an in-flight task.
  // This refreshes just the visible page — cheap compared to the old 1+N fan-out.
  useEffect(() => {
    if (!projectId) return;
    const hasInFlight = tasks.some(isTaskInFlight);
    if (!hasInFlight) return;
    const interval = setInterval(() => {
      void refreshTasks(tasksPage);
    }, 4000);
    return () => clearInterval(interval);
  }, [projectId, tasks, tasksPage, refreshTasks]);

  // If the currently-visible page becomes empty (e.g. after a delete) but the
  // list isn't actually empty, drop back to the previous page automatically.
  useEffect(() => {
    if (isLoadingTasks) return;
    if (tasks.length === 0 && tasksPage > 0 && totalTasks > 0) {
      setTasksPage((p) => Math.max(0, p - 1));
    }
  }, [tasks.length, tasksPage, totalTasks, isLoadingTasks]);

  // When a task the user is currently viewing transitions to "completed" /
  // "failed" and we don't have its outcome cached, fetch it automatically so
  // the panel shows the result without requiring a close/reopen.
  useEffect(() => {
    if (!projectId || !activeRunId) return;
    const activeTask = tasks.find((t) => t.id === activeRunId);
    if (!activeTask) return;
    const isDone =
      activeTask.status === "completed" || activeTask.status === "failed";
    if (!isDone) return;
    if (activeRunId in outcomesByTaskId) return; // already resolved or in cache
    if (loadingOutcomeForTaskId === activeRunId) return;

    setLoadingOutcomeForTaskId(activeRunId);
    const taskId = activeRunId;
    tasksApi
      .listTaskOutcomes(projectId, taskId)
      .then((outcomes) => {
        setOutcomesByTaskId((prev) => ({ ...prev, [taskId]: outcomes[0] }));
      })
      .catch((error) => {
        console.error("Failed to auto-load outcome for task", taskId, error);
      })
      .finally(() => {
        setLoadingOutcomeForTaskId((prev) => (prev === taskId ? null : prev));
      });
  }, [projectId, activeRunId, tasks, outcomesByTaskId, loadingOutcomeForTaskId]);

  const handleStartResize = () => {
    pendingChatWidthRef.current = chatWidth;
    setIsResizingChat(true);
  };

  useEffect(() => {
    if (!isResizingChat) return;

    const handlePointerMove = (event: PointerEvent) => {
      if (!chatContainerRef.current) return;
      const containerRect = chatContainerRef.current.getBoundingClientRect();
      pendingChatWidthRef.current = clampChatWidth(containerRect.right - event.clientX);
      if (resizeFrameRef.current === null) {
        resizeFrameRef.current = window.requestAnimationFrame(() => {
          if (chatPanelRef.current) {
            chatPanelRef.current.style.width = `${pendingChatWidthRef.current}px`;
          }
          resizeFrameRef.current = null;
        });
      }
    };

    const handlePointerUp = () => {
      setChatWidth(pendingChatWidthRef.current);
      setIsResizingChat(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    document.body.classList.add("resizing");
    document.body.style.cursor = "col-resize";

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      if (resizeFrameRef.current !== null) {
        window.cancelAnimationFrame(resizeFrameRef.current);
        resizeFrameRef.current = null;
      }
      document.body.classList.remove("resizing");
      document.body.style.cursor = "";
    };
  }, [clampChatWidth, isResizingChat]);


  const handleOpenLinkedDocInResourcesPanel = (docId: string) => {
    const linked = linkedDocuments.find((d) => d.docId === docId);
    openTab({ id: `linkedDoc:${docId}`, type: "linkedDoc", title: linked?.title || "Linked Document", documentId: docId });
  };

  const handleOpenDocument = (docId: string) => {
    const doc = documents.find((d) => d.id === docId);
    openTab({ id: `document:${docId}`, type: "document", title: doc?.title || "Document", documentId: docId });
  };

  const handleOpenArchive = (archiveId: string) => {
    const link = projectLinks.find((l) => l.archiveId === archiveId);
    openTab({ id: `archive:${archiveId}`, type: "archive", title: link?.title || link?.url || "Archive", archiveId, url: link?.url });
  };

  const handleOpenScreenshot = (screenshot: ScreenshotFile) => {
    openTab({
      id: `screenshot:${screenshot.name}`,
      type: "screenshot",
      title: screenshot.name,
      screenshot: { name: screenshot.name, imageUrl: screenshot.publicUrl },
    });
  };

  const handleOpenFileImage = async (file: ProjectFile) => {
    const { data, error } = await supabase.storage
      .from("project-files")
      .createSignedUrl(file.storagePath, 60 * 60);

    if (error || !data?.signedUrl) {
      toast.error("Unable to preview image");
      return;
    }

    openTab({
      id: `screenshot:${file.id}`,
      type: "screenshot",
      title: file.name,
      screenshot: { name: file.name, imageUrl: data.signedUrl },
    });
  };

  const handleOpenNote = (note: ProjectNote) => {
    openTab({ id: `note:${note.id}`, type: "note", title: note.title || "Note", note });
  };

  const handleOpenHighlight = (highlight: Highlight) => {
    const title = highlight.text?.trim().slice(0, 60) || "Highlight";
    openTab({ id: `highlight:${highlight.id}`, type: "highlight", title, highlight });
  };

  const handleOpenPdfFile = (file: ProjectFile) => {
    openTab({ id: `pdf:${file.id}`, type: "pdf", title: file.name, pdfFile: file });
  };

  const candidateTabId = (runId: string, resourceId: string) =>
    `candidate:${runId}:${resourceId}`;

  const handleOpenCandidateResource = (runId: string, resourceId: string) => {
    const run = automationRuns.find((r) => r.id === runId);
    const resource = run?.foundResources?.find((r) => r.id === resourceId);
    if (!run || !resource) return;
    if (!resource.url) {
      toast.error("Resource has no URL to preview");
      return;
    }
    const previewTitle = resource.title || resource.url || "Resource";
    openTab({
      id: candidateTabId(runId, resourceId),
      type: "candidateResource",
      title: previewTitle,
      candidate: {
        runId,
        resourceId,
        url: resource.url,
        title: previewTitle,
        description: resource.description,
        status: resource.status,
        archiveId:
          resource.archiveStatus === "success" ? resource.archiveId : undefined,
      },
    });
  };

  const handleSaveHighlight = async (updates: { note: string; color: Highlight["color"]; tags: string[]; projectId: string | null }) => {
    if (activeTab?.highlight) {
      await updateHighlight(activeTab.highlight.id, updates);
    }
  };

  const handleDeleteHighlight = async (highlightId: string) => {
    await deleteHighlight(highlightId);
    const tabId = `highlight:${highlightId}`;
    closeTab(tabId);
  };

  const handleOpenHighlightSource = () => {
    if (!activeTab?.highlight) return;
    const hl = activeTab.highlight;

    const isConversationHighlight = hl.sourceType === "conversation" ||
      hl.documentId?.startsWith("conversation:") ||
      !!hl.conversationId;

    if (isConversationHighlight) {
      const convId = hl.conversationId || hl.documentId?.replace("conversation:", "");
      if (convId) {
        navigate(`/chat?conversation=${convId}`);
      }
    } else {
      handleOpenDocument(hl.documentId);
    }
  };

  const handleSaveNote = async (title: string, content: string) => {
    if (!projectId) return;

    if (activeTab?.isNewNote) {
      await createNote(projectId, title, content);
      toast.success("Note created");
    } else if (activeTab?.note) {
      await updateNote(activeTab.note.id, { title, content });
      toast.success("Note saved");
    }
    if (activeTab) closeTab(activeTab.id);
  };

  const handleDeleteNote = async (noteId: string) => {
    await deleteNote(noteId);
    const tabId = `note:${noteId}`;
    closeTab(tabId);
    toast.success("Note deleted");
  };

  const project = projectId ? getProject(projectId) : undefined;
  const { members: projectMembers, isLoading: membersLoading, addMember, removeMember } = useProjectMembers(projectId);
  const [ownerAvatar, setOwnerAvatar] = useState<{ name: string; avatarUrl: string | null } | null>(null);

  useEffect(() => {
    if (!project?.userId) return;
    supabase
      .from("profiles")
      .select("name, email, avatar_url")
      .eq("id", project.userId)
      .single()
      .then(({ data }) => {
        if (data) setOwnerAvatar({ name: data.name || data.email || "?", avatarUrl: data.avatar_url || null });
      });
  }, [project?.userId]);
  const documents = projectId ? getProjectDocuments(projectId) : [];
  const linkedDocuments = projectId ? getProjectLinkedDocuments(projectId) : [];
  const projectLinks = projectId ? getProjectLinks(projectId) : [];
  // The Zotero export holds saved links and linked library documents; uploaded
  // files, notes and highlights are not part of it.
  const nothingToExport = projectLinks.length === 0 && linkedDocuments.length === 0;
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

  const sortedDocuments = useMemo(
    () => [...documents].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()),
    [documents]
  );
  useEffect(() => {
    const requestedDocumentId = searchParams.get("openDocumentId");
    if (!requestedDocumentId) return;
    if (activeTab?.documentId === requestedDocumentId) return;
    if (!documents.some((doc) => doc.id === requestedDocumentId)) return;
    handleOpenDocument(requestedDocumentId);
  }, [documents, activeTab, searchParams]);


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

  const handleExportLinks = async () => {
    if (!project || isExportingLinks) return;
    setIsExportingLinks(true);
    try {
      const { exported, skipped, combined } = await downloadProjectForZotero(project.id, project.title);
      if (exported === 0) {
        toast.info(
          skipped === 0
            ? "This project has nothing to export"
            : "None of this project's saved links is a web address, so there is nothing to export"
        );
        return;
      }
      const combinedNote =
        // A copy can be a link saved twice or a library document linked twice.
        combined === 0 ? "" : ` ${combined} ${combined === 1 ? "duplicate was" : "duplicates were"} combined.`;
      const skippedNote =
        skipped === 0
          ? ""
          : ` ${skipped} saved ${skipped === 1 ? "link is not a web address and was" : "links are not web addresses and were"} left out.`;
      toast.success(`Exported ${exported} ${exported === 1 ? "item" : "items"} for Zotero`, {
        description: `In Zotero, choose File > Import and pick the downloaded file.${combinedNote}${skippedNote}`,
      });
    } catch (error) {
      console.error("Exporting project failed", error);
      toast.error("Could not export. Try again.");
    } finally {
      setIsExportingLinks(false);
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

  const handleCreateAutomationOpen = () => {
    setLeftPanelTab("automations");
    if (isProjectChatCollapsed) setIsProjectChatCollapsed(false);
    setActiveRunId(undefined);
    setActiveRecurring(undefined);
    setModifySourceTaskId(undefined);
    setIsCreatingAutomation(true);
  };

  const handleOpenAutomationRun = async (run: AutomationRun) => {
    setLeftPanelTab("automations");
    if (isProjectChatCollapsed) setIsProjectChatCollapsed(false);
    setActiveRunId(run.id);
    setActiveRecurring(undefined);
    setModifySourceTaskId(undefined);
    setIsCreatingAutomation(true);

    // Lazy-load the outcome only if we don't have it cached yet.
    // Use `in` so a task with no outcome (cached as undefined) isn't refetched.
    if (!projectId) return;
    if (run.id in outcomesByTaskId) return;

    setLoadingOutcomeForTaskId(run.id);
    try {
      const outcomes = await tasksApi.listTaskOutcomes(projectId, run.id);
      setOutcomesByTaskId((prev) => ({ ...prev, [run.id]: outcomes[0] }));
    } catch (error) {
      // Don't cache on error so the user can retry by re-opening.
      console.error("Failed to load outcome for task", run.id, error);
    } finally {
      setLoadingOutcomeForTaskId((prev) => (prev === run.id ? null : prev));
    }
  };

  const handleOpenRecurring = (recurring: RecurringAutomation) => {
    setLeftPanelTab("automations");
    if (isProjectChatCollapsed) setIsProjectChatCollapsed(false);
    setActiveRecurring(recurring);
    setActiveRunId(undefined);
    setModifySourceTaskId(undefined);
    setIsCreatingAutomation(true);
  };

  const handleUpdateRecurring = async (
    id: string,
    updates: Partial<Pick<RecurringAutomation, "name" | "prompt" | "period">>
  ) => {
    if (!projectId) return;
    try {
      await tasksApi.updateTask(projectId, id, {
        name: updates.name,
        prompt: updates.prompt,
        recurrence: updates.period ?? undefined,
      });
      await refreshTasks();
      toast.success("Recurring task updated");
    } catch (error) {
      console.error("Failed to update recurring task", error);
      toast.error(error instanceof Error ? error.message : "Update failed");
    }
  };

  const handleRunAutomation = async (
    name: string,
    type: "document" | "resource_finder",
    prompt: string
  ) => {
    if (!projectId) return;
    try {
      await tasksApi.createTask(projectId, {
        name,
        type,
        prompt,
        is_recurring: false,
        auto_run: true,
      });
      setIsCreatingAutomation(false);
      setActiveRunId(undefined);
      setModifySourceTaskId(undefined);
      toast.success("Task queued");
      await refreshTasks();
    } catch (error) {
      console.error("Failed to create/run task", error);
      toast.error(error instanceof Error ? error.message : "Failed to run task");
    }
  };

  const handleRerunAutomation = async (runId: string) => {
    if (!projectId) return;
    const sourceTask = tasks.find((task) => task.id === runId && !task.is_recurring);
    if (!sourceTask) {
      toast.error("Task not found on the current page");
      return;
    }
    try {
      await tasksApi.createTask(projectId, {
        name: sourceTask.name,
        type: sourceTask.type,
        prompt: sourceTask.prompt,
        output_instructions:
          sourceTask.type === "document" ? sourceTask.output_instructions : null,
        document_prompt_template_id:
          sourceTask.type === "document"
            ? sourceTask.document_prompt_template_id
            : null,
        is_recurring: false,
        auto_run: true,
      });
      toast.success("Task re-run queued");
      setLeftPanelTab("automations");
      await refreshTasks();
    } catch (error) {
      console.error("Failed to re-run task", error);
      toast.error(error instanceof Error ? error.message : "Failed to re-run task");
    }
  };

  const handleModifyAndRun = (runId: string) => {
    const sourceTask = tasks.find((task) => task.id === runId && !task.is_recurring);
    if (!sourceTask) {
      toast.error("Task not found on the current page");
      return;
    }
    setLeftPanelTab("automations");
    if (isProjectChatCollapsed) setIsProjectChatCollapsed(false);
    setModifySourceTaskId(sourceTask.id);
    setActiveRunId(undefined);
    setActiveRecurring(undefined);
    setIsCreatingAutomation(true);
  };

  // Approve a task proposed by the chat assistant — same flow as the manual
  // "Run task" form, plus a tab switch so the user can see it run. Recurring
  // proposals are persisted with a schedule and ALSO triggered immediately so
  // the user gets a first run right away (the scheduler then takes over for
  // subsequent runs at next_run_at).
  const handleApproveTaskProposal = async (proposal: {
    name: string;
    taskType: "document" | "resource_finder";
    prompt: string;
    outputInstructions?: string;
    isRecurring: boolean;
    recurrence: "daily" | "weekly" | "monthly" | null;
  }): Promise<{ taskId: string }> => {
    if (!projectId) {
      throw new Error("No active project");
    }
    const recurrence = proposal.isRecurring ? proposal.recurrence ?? "weekly" : null;
    const task = await tasksApi.createTask(projectId, {
      name: proposal.name,
      type: proposal.taskType,
      prompt: proposal.prompt,
      output_instructions: proposal.outputInstructions ?? null,
      is_recurring: proposal.isRecurring,
      recurrence,
      auto_run: true,
    });
    toast.success(
      proposal.isRecurring
        ? `Saved as ${recurrence} task — first run queued`
        : "Task queued"
    );
    await refreshTasks();
    setLeftPanelTab("automations");
    return { taskId: task.id };
  };

  const handleSaveAsRecurring = async (
    runId: string,
    period: "daily" | "weekly" | "monthly"
  ) => {
    if (!projectId) return;
    const run = automationRuns.find((r) => r.id === runId);
    if (!run) return;
    try {
      await tasksApi.createTask(projectId, {
        name: run.name,
        type: run.type,
        prompt: run.prompt,
        is_recurring: true,
        recurrence: period,
        auto_run: true,
      });
      await refreshTasks();
      toast.success(`Saved as ${period} task`);
    } catch (error) {
      console.error("Failed to save recurring task", error);
      toast.error(error instanceof Error ? error.message : "Save failed");
    }
  };

  const handleDeleteRecurring = async (id: string) => {
    if (!projectId) return;
    try {
      await tasksApi.deleteTask(projectId, id);
      setOutcomesByTaskId((prev) => {
        if (!(id in prev)) return prev;
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await refreshTasks();
    } catch (error) {
      console.error("Failed to delete recurring task", error);
      toast.error(error instanceof Error ? error.message : "Delete failed");
    }
  };

  const approveOutcomeIfNeeded = async (taskId: string, outcomeId?: string) => {
    if (!projectId || !outcomeId) return;
    const outcome = outcomesByTaskId[taskId];
    if (!outcome || outcome.status !== "pending_approval") return;
    try {
      const updated = await tasksApi.approveOutcome(projectId, outcomeId, user?.id);
      setOutcomesByTaskId((prev) => ({ ...prev, [taskId]: updated }));
    } catch (error) {
      console.error("Failed to approve outcome", error);
    }
  };

  const handleApproveResource = async (runId: string, resourceId: string) => {
    const run = automationRuns.find((r) => r.id === runId);
    const resource = run?.foundResources?.find((r) => r.id === resourceId);
    if (!resource || !projectId) return;
    if (!resource.url) {
      toast.error("Resource has no URL to add");
      return;
    }
    try {
      const linkId = await addProjectLink(projectId, resource.url, resource.title);
      setApprovedResourceIds((prev) => {
        const next = { ...prev };
        const set = new Set(next[runId] ?? []);
        set.add(resourceId);
        next[runId] = set;
        return next;
      });
      setRejectedResourceIds((prev) => {
        if (!prev[runId]) return prev;
        const set = new Set(prev[runId]);
        set.delete(resourceId);
        return { ...prev, [runId]: set };
      });
      await approveOutcomeIfNeeded(runId, run?.outcomeId);
      closeTab(candidateTabId(runId, resourceId));
      toast.success("Added to resources");

      // The task may have already pre-archived this link. If so, reuse that
      // snapshot instead of paying for another Playwright render.
      if (linkId && resource.archiveStatus === 'success' && resource.archiveId) {
        void updateProjectLink(linkId, {
          archiveId: resource.archiveId,
          archiveStatus: 'success',
        });
      } else if (linkId) {
        // Kick off archiving in the background so the link doesn't stay stuck
        // on `archive_status = 'pending'` (which shows a perpetual spinner).
        void (async () => {
          try {
            const { data, error } = await supabase.functions.invoke('archive-url', {
              body: {
                url: resource.url,
                projectId,
                title: resource.title || undefined,
              },
            });
            if (error || !data?.archiveId) {
              console.error('Archive error for approved resource:', error);
              await updateProjectLink(linkId, { archiveStatus: 'failed' });
              toast.warning('Archiving failed', {
                description: "The link was saved but couldn't be archived.",
              });
            } else {
              await updateProjectLink(linkId, {
                archiveId: data.archiveId,
                archiveStatus: 'success',
              });
            }
          } catch (err) {
            console.error('Archive request error for approved resource:', err);
            await updateProjectLink(linkId, { archiveStatus: 'failed' });
            toast.warning('Archiving failed', {
              description: "The link was saved but couldn't be archived.",
            });
          }
        })();
      }
    } catch (error) {
      console.error("Failed to approve resource", error);
      toast.error(error instanceof Error ? error.message : "Failed to add resource");
    }
  };

  const handleRejectResource = (runId: string, resourceId: string) => {
    setRejectedResourceIds((prev) => {
      const next = { ...prev };
      const set = new Set(next[runId] ?? []);
      set.add(resourceId);
      next[runId] = set;
      return next;
    });
    setApprovedResourceIds((prev) => {
      if (!prev[runId]) return prev;
      const set = new Set(prev[runId]);
      set.delete(resourceId);
      return { ...prev, [runId]: set };
    });
    closeTab(candidateTabId(runId, resourceId));
  };

  const handleApproveDocumentOutcome = async (runId: string) => {
    if (!projectId) return;
    const run = automationRuns.find((r) => r.id === runId);
    if (!run || run.type !== "document" || !run.outcomeId) return;
    const title = run.outcomeDocumentTitle || run.name || "Generated Document";
    const rawContent = run.documentContent || run.summary || "";
    // The editor already renders the document's title separately, so strip a
    // leading H1 from the generated markdown to avoid the heading showing up
    // twice.
    const content = rawContent.replace(/^\s*#\s+[^\n]*\n+/, "");
    try {
      // createDocument hard-codes `content: ''` and only stores the 3rd arg in
      // the `description` column, so we write the generated markdown into the
      // actual `content` field with a follow-up update.
      const documentId = await createDocument(projectId, title, "");
      if (documentId) {
        if (content) {
          await updateDocument(documentId, { content, status: "complete" });
        }
        handleOpenDocument(documentId);
      }
      await tasksApi.approveOutcome(projectId, run.outcomeId, user?.id);
      await refreshTasks();
      toast.success("Document added to project");
    } catch (error) {
      console.error("Failed to approve document outcome", error);
      toast.error(error instanceof Error ? error.message : "Approval failed");
    }
  };

  const handleRejectDocumentOutcome = async (runId: string) => {
    if (!projectId) return;
    const run = automationRuns.find((r) => r.id === runId);
    if (!run?.outcomeId) return;
    try {
      await tasksApi.rejectOutcome(projectId, run.outcomeId, user?.id);
      await refreshTasks();
      toast.success("Outcome rejected");
    } catch (error) {
      console.error("Failed to reject outcome", error);
      toast.error(error instanceof Error ? error.message : "Reject failed");
    }
  };

  const handleDeleteAutomationRun = async (runId: string) => {
    if (!projectId) return;
    try {
      await tasksApi.deleteTask(projectId, runId);
      setIsCreatingAutomation(false);
      setActiveRunId(undefined);
      setOutcomesByTaskId((prev) => {
        if (!(runId in prev)) return prev;
        const next = { ...prev };
        delete next[runId];
        return next;
      });
      // Close any open candidate-resource preview tabs that belong to this run.
      tabs
        .filter(
          (t) => t.type === "candidateResource" && t.candidate?.runId === runId
        )
        .forEach((t) => closeTab(t.id));
      await refreshTasks();
      toast.success("Task deleted");
    } catch (error) {
      console.error("Failed to delete task", error);
      toast.error(error instanceof Error ? error.message : "Delete failed");
    }
  };

  const resourcesContent = (
    <div
      className="relative flex flex-col h-full"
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
      <div className="shrink-0 flex items-center gap-2 px-4 pt-4 pb-2">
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
            setResourceTypeFilter(value as "all" | "document" | "link" | "screenshot" | "highlight" | "note")
          }
        >
          <SelectTrigger className="h-9 w-[110px] shrink-0 text-sm">
            <SelectValue placeholder="Filter type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="document">Documents</SelectItem>
            <SelectItem value="link">Links</SelectItem>
            <SelectItem value="screenshot">Images</SelectItem>
            <SelectItem value="highlight">Highlights</SelectItem>
            <SelectItem value="note">Notes</SelectItem>
          </SelectContent>
        </Select>
        {/* The title is on the span: a disabled button gets no hover. */}
        <span
          className="inline-flex shrink-0"
          title={nothingToExport ? "Nothing to export" : "Export for Zotero"}
        >
          <Button
            size="icon"
            variant="outline"
            className="h-9 w-9"
            onClick={handleExportLinks}
            disabled={isExportingLinks || nothingToExport}
            aria-label="Export for Zotero"
          >
            {isExportingLinks ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          </Button>
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="default" className="h-9 w-9 shrink-0">
              <Plus className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={handleNewDocument} disabled={isCreatingDocument}>
              <FileText className="h-4 w-4 mr-2" />
              New Document
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setAddFileDefaultTab('library'); setIsAddFileDialogOpen(true); }}>
              <Search className="h-4 w-4 mr-2" />
              Search Library
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setAddFileDefaultTab('url'); setIsAddFileDialogOpen(true); }}>
              <LinkIcon className="h-4 w-4 mr-2" />
              Add URL
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setAddFileDefaultTab('upload'); setIsAddFileDialogOpen(true); }}>
              <Upload className="h-4 w-4 mr-2" />
              Upload File
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => {
              openTab({ id: "note:new", type: "note", title: "New Note", note: null, isNewNote: true });
            }}>
              <NotebookPen className="h-4 w-4 mr-2" />
              Write
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setNewFolderTrigger(t => t + 1)}>
              <FolderClosed className="h-4 w-4 mr-2" />
              New Folder
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex-1 overflow-auto px-4 pb-4">
      <ProjectResourcesTab
        projectId={project.id}
        newFolderTrigger={newFolderTrigger}
        documents={sortedDocuments}
        files={projectFiles}
        screenshots={screenshots}
        linkedDocuments={linkedDocuments}
        projectLinks={projectLinks}
        notes={projectNotes}
        highlights={projectHighlights}
        searchQuery={resourceSearch}
        resourceTypeFilter={resourceTypeFilter}
        onDocumentOpen={(doc) => handleOpenDocument(doc.id)}
        onFileDownload={downloadProjectFile}
        onFileImageOpen={handleOpenFileImage}
        onFileRemove={handleFileRemove}
        onDocumentDelete={deleteDocument}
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
    </div>
  );

  const handleClosePanel = () => {
    setIsCreatingAutomation(false);
    setActiveRunId(undefined);
    setActiveRecurring(undefined);
    setModifySourceTaskId(undefined);
  };

  const automationsContent = isLoadingTasks && !isCreatingAutomation ? (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
      <Loader2 className="h-5 w-5 animate-spin" />
      <span className="text-xs">Loading tasks…</span>
    </div>
  ) : isCreatingAutomation ? (
    activeRecurring ? (
      <RecurringEditPanel
        key={activeRecurring.id}
        recurring={activeRecurring}
        projectId={projectId ?? ""}
        onUpdate={handleUpdateRecurring}
        onDelete={handleDeleteRecurring}
        onClose={handleClosePanel}
      />
    ) : activeAutomationRun ? (
      <ProjectAutomationCreatePanel
        key={activeAutomationRun.id}
        run={activeAutomationRun}
        onSaveAsRecurring={handleSaveAsRecurring}
        onRerun={handleRerunAutomation}
        onModifyAndRun={handleModifyAndRun}
        onApproveResource={handleApproveResource}
        onRejectResource={handleRejectResource}
        onOpenResource={handleOpenCandidateResource}
        activeResourceId={
          activeTab?.type === "candidateResource" &&
          activeTab.candidate?.runId === activeAutomationRun.id
            ? activeTab.candidate.resourceId
            : undefined
        }
        onApproveDocument={handleApproveDocumentOutcome}
        onRejectDocument={handleRejectDocumentOutcome}
        onDelete={handleDeleteAutomationRun}
        onClose={handleClosePanel}
        isLoadingOutcome={loadingOutcomeForTaskId === activeAutomationRun.id}
      />
    ) : (
      <AutomationCreateForm
        key={modifySourceTask?.id ?? "new-task"}
        title={modifySourceTask ? "Modify Task" : "New Task"}
        submitLabel={modifySourceTask ? "Run as new task" : "Run task"}
        initialValues={
          modifySourceTask
            ? {
                name: modifySourceTask.name,
                type: modifySourceTask.type,
                prompt: modifySourceTask.prompt,
              }
            : undefined
        }
        onSave={handleRunAutomation}
        onClose={handleClosePanel}
      />
    )
  ) : (
    <ProjectAutomationsTab
      runs={automationRuns}
      recurringAutomations={recurringAutomations}
      onCreateAutomation={handleCreateAutomationOpen}
      onOpenRun={handleOpenAutomationRun}
      onRerun={handleRerunAutomation}
      onModifyAndRun={handleModifyAndRun}
      onOpenRecurring={handleOpenRecurring}
      onSetRecurring={handleSaveAsRecurring}
      onDeleteRecurring={handleDeleteRecurring}
      page={tasksPage}
      pageSize={TASKS_PAGE_SIZE}
      totalCount={totalTasks}
      onPageChange={setTasksPage}
      isPaging={isPagingTasks}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Page Header */}
      <div className={cn("group relative h-[168px] shrink-0 border-b border-border bg-secondary", project.coverImageUrl && "cursor-pointer")} onClick={() => project.coverImageUrl && setIsEditDialogOpen(true)}>
        {project.coverImageUrl && (
          <>
            <img
              src={project.coverImageUrl}
              alt={`${project.title} cover`}
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-black/10 transition-colors group-hover:from-black/75" />
          </>
        )}

        <div className={cn("relative z-10 flex h-full flex-col justify-between px-4 py-4 md:px-7", project.coverImageUrl && "text-white")}>
          <div className="flex items-start justify-between gap-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => { e.stopPropagation(); navigate("/projects"); }}
              className={cn("-ml-2 gap-1.5", project.coverImageUrl && "bg-black/35 text-white hover:bg-black/55 hover:text-white")}
            >
              <ArrowLeft className="h-4 w-4" />
              Projects
            </Button>

          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            {isProjectChatCollapsed && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLeftPanelTab("assistant");
                  setIsProjectChatCollapsed(false);
                }}
                className={cn(project.coverImageUrl && "bg-black/40 text-white hover:bg-black/60 hover:text-white")}
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                Agent
              </Button>
            )}
            <ShareProjectDialog
              projectId={project.id}
              ownerId={project.userId}
              members={projectMembers}
              isLoadingMembers={membersLoading}
              addMember={addMember}
              removeMember={removeMember}
            >
              {projectMembers.length > 0 ? (
                <button
                  className={cn(
                    "flex items-center -space-x-1.5 rounded-md px-1 py-1 hover:opacity-80 transition-opacity",
                    project.coverImageUrl && "bg-black/40 hover:bg-black/60"
                  )}
                >
                  {(() => {
                    const all = [
                      { key: "owner", avatarUrl: ownerAvatar?.avatarUrl ?? null, name: ownerAvatar?.name ?? "?" },
                      ...projectMembers.map((m) => ({ key: m.userId, avatarUrl: m.avatarUrl, name: m.name })),
                    ];
                    const visible = all.slice(0, 4);
                    const overflow = all.length - 4;
                    return (
                      <>
                        {visible.map((p) => (
                          <Avatar key={p.key} className="h-6 w-6 ring-2 ring-black/40">
                            {p.avatarUrl && <AvatarImage src={p.avatarUrl} className="object-cover" />}
                            <AvatarFallback className="text-[10px] bg-muted">
                              {p.name[0]?.toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                        ))}
                        {overflow > 0 && (
                          <div className="h-6 w-6 ring-2 ring-black/40 rounded-full bg-muted flex items-center justify-center text-[10px] font-medium text-muted-foreground">
                            +{overflow}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn(project.coverImageUrl && "bg-black/40 text-white hover:bg-black/60 hover:text-white")}
                >
                  <Users className="h-4 w-4 mr-1.5" />
                  Share
                </Button>
              )}
            </ShareProjectDialog>

            <Button
              variant="ghost"
              size="icon"
              onClick={() => toggleProjectStar(project.id)}
              className={cn(project.coverImageUrl && "bg-black/40 text-white hover:bg-black/60 hover:text-white")}
            >
              <Star className={cn("h-5 w-5", project.starred && "fill-yellow-400 text-yellow-400")} />
            </Button>

            {user?.id === project.userId && (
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
            )}
          </div>
          </div>

          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight md:text-[28px]">{project.title}</h1>
            <p className={cn("mt-1 truncate text-sm text-muted-foreground", project.coverImageUrl && "text-white/80")}>
              {[project.description, `${resourcesCount} resources`, `Updated ${formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
      </div>

      {/* Archived projects are hidden from this person's list, sidebar and pickers (PIP-1636). */}
      {archives.isArchived(project.id) && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/60 px-4 py-2 text-sm md:px-6">
          <span className="flex items-center gap-2 text-muted-foreground">
            <Archive className="h-4 w-4 shrink-0" />
            You archived this project. It is hidden from your Projects list.
          </span>
          <Button variant="outline" size="sm" onClick={() => archives.restore(project.id, project.title)}>
            <ArchiveRestore className="h-4 w-4 mr-1.5" />
            Restore
          </Button>
        </div>
      )}

      {/* Three-column body */}
      <div className="flex flex-1 min-h-0" ref={chatContainerRef}>

        {/* Left panel — AI Assistant / Automations */}
        {!isProjectChatCollapsed ? (
          <div
            ref={chatPanelRef}
            className="hidden lg:flex lg:order-3 flex-col border-l border-border bg-background"
            style={{ width: `${chatWidth}px`, flexShrink: 0 }}
          >
            {/* Left panel tab bar */}
            <div className="shrink-0 border-b border-border flex items-stretch h-[40px] bg-muted/30">
              <button
                onClick={() => setLeftPanelTab("assistant")}
                className={cn(
                  "flex items-center px-4 text-xs font-medium border-r border-border transition-colors shrink-0",
                  leftPanelTab === "assistant"
                    ? "bg-background text-foreground shadow-[inset_0_-1px_0_hsl(var(--primary))]"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                Chat
              </button>
              <button
                onClick={() => setLeftPanelTab("automations")}
                className={cn(
                  "flex items-center px-4 text-xs font-medium border-r border-border transition-colors shrink-0",
                  leftPanelTab === "automations"
                    ? "bg-background text-foreground shadow-[inset_0_-1px_0_hsl(var(--primary))]"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                )}
              >
                Tasks
              </button>
              <div className="flex-1" />
              <button
                className="px-3 text-xs text-muted-foreground hover:text-foreground transition-colors shrink-0"
                onClick={() => setIsProjectChatCollapsed(true)}
              >
                close
              </button>
            </div>

            {/* Left panel content — both tabs stay mounted so their state
                (chat history, draft input, task proposals) survives tab
                switches. The inactive one is hidden via CSS. */}
            <div className="flex-1 min-h-0 overflow-hidden relative">
              <div
                className={`absolute inset-0 ${leftPanelTab === "assistant" ? "" : "hidden"}`}
              >
                {newProjectChat ? (
                  <ProjectAskJack
                    project={project}
                    openedDocument={openedDocumentForChat}
                    openedDocumentVersions={openedDocumentVersions}
                    onDocumentUpdated={({ documentId, content, wordCount, versionId, versionNumber, changeSummary }) => {
                      applyRemoteDocumentUpdate(documentId, {
                        content,
                        wordCount,
                        versionId,
                        versionNumber,
                        changeDescription: changeSummary,
                      });
                    }}
                    onVersionRestored={({ documentId, content, wordCount, versionId, versionNumber }) => {
                      applyRemoteDocumentUpdate(documentId, {
                        content,
                        wordCount,
                        versionId,
                        versionNumber,
                        changeDescription: `Restored version`,
                      });
                    }}
                    onTaskProposalApproved={handleApproveTaskProposal}
                    whenSaved={() => pendingSaveRef.current}
                  />
                ) : (
                  <ChatPanel
                    isCollapsed={false}
                    onToggle={() => setIsProjectChatCollapsed(true)}
                    projectId={project.id}
                    openedDocument={openedDocumentForChat}
                    openedDocumentVersions={openedDocumentVersions}
                    onDocumentUpdated={({ documentId, content, wordCount, versionId, versionNumber, changeSummary }) => {
                      applyRemoteDocumentUpdate(documentId, {
                        content,
                        wordCount,
                        versionId,
                        versionNumber,
                        changeDescription: changeSummary,
                      });
                    }}
                    onVersionRestored={({ documentId, content, wordCount, versionId, versionNumber }) => {
                      applyRemoteDocumentUpdate(documentId, {
                        content,
                        wordCount,
                        versionId,
                        versionNumber,
                        changeDescription: `Restored version`,
                      });
                    }}
                    onTaskProposalApproved={handleApproveTaskProposal}
                  />
                )}
              </div>
              <div
                className={`absolute inset-0 overflow-hidden ${leftPanelTab === "assistant" ? "hidden" : ""}`}
              >
                {automationsContent}
              </div>
            </div>
          </div>
        ) : null}

        {/* Left resize handle */}
        {!isProjectChatCollapsed && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat panel"
            className={cn(
              "hidden lg:flex lg:order-2 w-1 shrink-0 cursor-col-resize bg-border/60 transition-colors",
              isResizingChat ? "bg-primary/60" : "hover:bg-primary/40"
            )}
            onPointerDown={handleStartResize}
          />
        )}

        {/* Right resize handle */}
        {/* Right panel — Resources */}
        <div
          ref={resourcesPanelRef}
          className="hidden lg:flex lg:order-1 flex-col border-r border-border bg-background min-w-0"
          style={{ flex: 1 }}
        >
            <ResourceTabBar
              tabs={tabs}
              activeTabId={activeTabId}
              onTabClick={setActiveTab}
              onTabClose={closeTab}
              onReorder={reorderTabs}
              onShowAllResources={() => setActiveTab(null)}
            />
            <div className="flex-1 min-h-0 overflow-hidden">
              {activeTab ? (
                <ResourceTabContent
                  tab={activeTab}
                  projectId={project.id}
                  documents={documents}
                  isSaving={isSaving}
                  allTags={getAllTags()}
                  onClose={() => closeTab(activeTab.id)}
                  onContentChange={(docId, content) => {
                    pendingSaveRef.current = updateDocument(docId, { content, status: "complete" });
                    setIsSaving(true);
                    if (savingTimerRef.current) clearTimeout(savingTimerRef.current);
                    savingTimerRef.current = setTimeout(() => setIsSaving(false), 1500);
                  }}
                  onTitleChange={(docId, title) => { updateDocument(docId, { title }); if (activeTab) updateTabTitle(activeTab.id, title || "Untitled"); }}
                  onSaveNote={handleSaveNote}
                  onSaveHighlight={handleSaveHighlight}
                  onDeleteHighlight={handleDeleteHighlight}
                  onDownloadFile={downloadProjectFile}
                  onApproveCandidate={handleApproveResource}
                  onRejectCandidate={handleRejectResource}
                />
              ) : (
                resourcesContent
              )}
            </div>
        </div>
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
        defaultTab={addFileDefaultTab}
        projectId={project.id}
        existingDocIds={linkedDocuments.map(d => d.docId).filter((id): id is string => !!id)}
        existingLinks={projectLinks}
        onLibraryDocumentAdd={handleLibraryDocumentAdd}
        onUrlAdd={handleUrlAdd}
        onUrlArchiveComplete={handleUrlArchiveComplete}
        onUrlArchiveFailed={handleUrlArchiveFailed}
        onFilesAdd={handleFilesAdd}
      />
      <DeleteProjectDialog
        project={isDeleteDialogOpen ? project : null}
        onOpenChange={setIsDeleteDialogOpen}
        onConfirm={handleDeleteProject}
      />
    </div>
  );
}
