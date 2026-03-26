import { useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, FileText, MoreHorizontal, Pencil, Trash2, Search, X, Archive, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjects, LinkedDocument, ProjectNote, ScreenshotFile } from "@/contexts/ProjectsContext";
import { useHighlights, Highlight } from "@/contexts/HighlightsContext";
import { DocumentCard } from "@/components/projects/DocumentCard";
import { CreateDocumentDialog } from "@/components/projects/CreateDocumentDialog";
import { EditProjectDialog } from "@/components/projects/EditProjectDialog";
import { ProjectFilesTab, ProjectFilesTabRef } from "@/components/projects/ProjectFilesTab";
import { ProjectNotesTab } from "@/components/projects/ProjectNotesTab";
import { ProjectHighlightsTab } from "@/components/projects/ProjectHighlightsTab";
import { AddFileDialog } from "@/components/projects/AddFileDialog";
import { DocumentViewerPanel } from "@/components/feed/DocumentViewerPanel";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";
import { FullscreenNoteEditor } from "@/components/projects/FullscreenNoteEditor";
import { HighlightEditorPanel } from "@/components/projects/HighlightEditorPanel";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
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

export default function ProjectDetailPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();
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
    getProjectFiles,
    getProjectScreenshots,
    toggleProjectStar,
  } = useProjects();
  const { getHighlightsForProject, updateHighlight, deleteHighlight, getAllTags } = useHighlights();

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isAddFileDialogOpen, setIsAddFileDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("documents");
  const [fileSearch, setFileSearch] = useState("");
  const [highlightSearch, setHighlightSearch] = useState("");
  const [noteSearch, setNoteSearch] = useState("");
  const [openDocumentId, setOpenDocumentId] = useState<string | null>(null);
  const [openArchiveId, setOpenArchiveId] = useState<string | null>(null);
  const [openNote, setOpenNote] = useState<ProjectNote | null>(null);
  const [openHighlight, setOpenHighlight] = useState<Highlight | null>(null);
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const filesTabRef = useRef<ProjectFilesTabRef>(null);

  // Determine if any panel is open (notes use fullscreen overlay)
  const isPanelOpen = openDocumentId || openArchiveId || openHighlight;
  const isNoteEditorOpen = openNote || isCreatingNote;

  const closePanels = () => {
    setOpenDocumentId(null);
    setOpenArchiveId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
  };

  const handleOpenDocument = (docId: string) => {
    setOpenArchiveId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenDocumentId(docId);
  };

  const handleOpenArchive = (archiveId: string) => {
    setOpenDocumentId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenArchiveId(archiveId);
  };

  const handleOpenNote = (note: ProjectNote) => {
    setOpenDocumentId(null);
    setOpenArchiveId(null);
    setOpenHighlight(null);
    setIsCreatingNote(false);
    setOpenNote(note);
  };

  const handleCreateNewNote = () => {
    setOpenDocumentId(null);
    setOpenArchiveId(null);
    setOpenNote(null);
    setOpenHighlight(null);
    setIsCreatingNote(true);
  };

  const handleOpenHighlight = (highlight: Highlight) => {
    setOpenDocumentId(null);
    setOpenArchiveId(null);
    setOpenNote(null);
    setIsCreatingNote(false);
    setOpenHighlight(highlight);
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

  // Use only real highlights from the database
  const projectHighlights: Highlight[] = realHighlights;

  // Sort documents by most recently updated
  const sortedDocuments = [...documents].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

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

  return (
    <div className="flex h-full">
      {/* Main Content Panel */}
      <div className={cn(
        "transition-all duration-300 overflow-auto w-full",
        isPanelOpen && "md:w-1/2"
      )}>
        {/* Cover Image Banner */}
        {project.coverImageUrl ? (
          <div className="relative w-full h-48 bg-muted">
            <img 
              src={project.coverImageUrl} 
              alt={`${project.title} cover`}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-black/20" />
            
            {/* Overlay Controls */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/projects")}
              className="absolute top-4 left-4 bg-black/40 hover:bg-black/60 text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            
            {/* Star and Menu buttons */}
            <div className="absolute top-4 right-4 flex items-center gap-2">
              <Button 
                variant="ghost" 
                size="icon"
                onClick={() => toggleProjectStar(project.id)}
                className="bg-black/40 hover:bg-black/60 text-white"
              >
                <Star className={cn("h-5 w-5", project.starred && "fill-yellow-400 text-yellow-400")} />
              </Button>
              
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button 
                    variant="ghost" 
                    size="icon"
                    className="bg-black/40 hover:bg-black/60 text-white"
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
            
            {/* Title at bottom of image */}
            <div className="absolute bottom-4 left-6 right-6">
              <h1 className="text-2xl font-bold text-white">{project.title}</h1>
              {project.description && (
                <p className="text-white/80 mt-1 max-w-2xl">
                  {project.description}
                </p>
              )}
            </div>
          </div>
        ) : (
          /* Header without cover image */
          <div className="p-6 pb-0 max-w-7xl mx-auto">
            <div className="flex items-start justify-between">
              <div className="flex items-start gap-4">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => navigate("/projects")}
                  className="mt-1"
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div>
                  <h1 className="text-2xl font-bold">{project.title}</h1>
                  {project.description && (
                    <p className="text-muted-foreground mt-1 max-w-2xl">
                      {project.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button 
                  variant="ghost" 
                  size="icon"
                  onClick={() => toggleProjectStar(project.id)}
                >
                  <Star className={cn("h-5 w-5", project.starred && "fill-yellow-400 text-yellow-400")} />
                </Button>
                
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon">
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
        )}

        <div className="p-6 max-w-7xl mx-auto space-y-6">
          {/* Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <div className="border-b border-border">
              <div className="flex gap-6">
                <button
                  onClick={() => setActiveTab("documents")}
                  className={cn(
                    "pb-3 text-lg font-medium transition-colors border-b-2 -mb-px",
                    activeTab === "documents"
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Documents
                </button>
                <button
                  onClick={() => setActiveTab("files")}
                  className={cn(
                    "pb-3 text-lg font-medium transition-colors border-b-2 -mb-px flex items-center gap-2",
                    activeTab === "files"
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Files
                  {(projectFiles.length + linkedDocuments.length + projectLinks.length + screenshots.length) > 0 && (
                    <span className="text-xs bg-muted px-1.5 py-0.5 rounded-full">
                      {projectFiles.length + linkedDocuments.length + projectLinks.length + screenshots.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setActiveTab("highlights")}
                  className={cn(
                    "pb-3 text-lg font-medium transition-colors border-b-2 -mb-px flex items-center gap-2",
                    activeTab === "highlights"
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Highlights
                  {projectHighlights.length > 0 && (
                    <span className="text-xs bg-muted px-1.5 py-0.5 rounded-full">
                      {projectHighlights.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setActiveTab("notes")}
                  className={cn(
                    "pb-3 text-lg font-medium transition-colors border-b-2 -mb-px flex items-center gap-2",
                    activeTab === "notes"
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                >
                  Notes
                  {projectNotes.length > 0 && (
                    <span className="text-xs bg-muted px-1.5 py-0.5 rounded-full">
                      {projectNotes.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            <TabsContent value="documents" className="mt-6">
              <div className="flex items-center justify-between mb-4">
                <div /> {/* Spacer */}
                <Button onClick={() => setIsCreateDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  New Document
                </Button>
              </div>

              {sortedDocuments.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
                  <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium text-foreground mb-2">
                    No documents yet
                  </h3>
                  <p className="text-muted-foreground text-center mb-4 max-w-sm">
                    Create your first document to start generating content with AI assistance.
                  </p>
                  <Button onClick={() => setIsCreateDialogOpen(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Create your first document
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {sortedDocuments.map((doc) => (
                    <DocumentCard key={doc.id} document={doc} projectId={project.id} />
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="files" className="mt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search files..."
                    value={fileSearch}
                    onChange={(e) => setFileSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Button onClick={() => setIsAddFileDialogOpen(true)}>
                  <Plus className="h-4 w-4 mr-2" />
                  Add File
                </Button>
              </div>
              <ProjectFilesTab
                ref={filesTabRef}
                projectId={project.id}
                files={projectFiles}
                screenshots={screenshots}
                linkedDocuments={linkedDocuments}
                projectLinks={projectLinks}
                searchQuery={fileSearch}
                onFilesAdd={handleFilesAdd}
                onFileRemove={handleFileRemove}
                onLinkedDocumentRemove={removeLinkedDocument}
                onLinkedDocumentView={handleOpenDocument}
                onProjectLinkRemove={removeProjectLink}
                onArchiveView={handleOpenArchive}
              />
            </TabsContent>

            <TabsContent value="highlights" className="mt-6">
              <div className="relative mb-4 max-w-sm">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search highlights..."
                  value={highlightSearch}
                  onChange={(e) => setHighlightSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <ProjectHighlightsTab
                highlights={projectHighlights}
                searchQuery={highlightSearch}
                onHighlightClick={handleOpenHighlight}
                onHighlightEdit={handleOpenHighlight}
                onHighlightDelete={handleDeleteHighlight}
              />
            </TabsContent>

            <TabsContent value="notes" className="mt-6">
              <div className="flex items-center justify-between mb-4">
                <div className="relative w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search notes..."
                    value={noteSearch}
                    onChange={(e) => setNoteSearch(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Button onClick={handleCreateNewNote}>
                  <Plus className="h-4 w-4 mr-2" />
                  New Note
                </Button>
              </div>
              <ProjectNotesTab
                notes={projectNotes}
                searchQuery={noteSearch}
                onNoteClick={handleOpenNote}
                onNoteEdit={handleOpenNote}
                onNoteDelete={handleDeleteNote}
                onCreateNew={handleCreateNewNote}
              />
            </TabsContent>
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

      {/* Fullscreen Note Editor */}
      {isNoteEditorOpen && (
        <FullscreenNoteEditor
          note={openNote}
          isNew={isCreatingNote}
          onSave={handleSaveNote}
          onClose={closePanels}
        />
      )}

      {/* Viewer Panel - for documents, archives, and highlights (hidden on mobile) */}
      {isPanelOpen && (
        <div className="hidden md:flex w-1/2 border-l border-border flex-col">
          {openHighlight ? (
            /* Highlight Editor */
            <HighlightEditorPanel
              highlight={openHighlight}
              existingTags={getAllTags()}
              onSave={handleSaveHighlight}
              onDelete={() => handleDeleteHighlight(openHighlight.id)}
              onOpenSource={handleOpenHighlightSource}
              onClose={closePanels}
              hideProjectSelector={true}
            />
          ) : (
            /* Document/Archive Viewer */
            <>
              <div className="flex items-center justify-between p-3 border-b border-border bg-muted/30">
                <div className="flex items-center gap-2">
                  {openArchiveId ? (
                    <Archive className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <FileText className="h-4 w-4 text-muted-foreground" />
                  )}
                  <span className="text-sm font-medium">
                    {openArchiveId ? "Archived Content" : "Document Preview"}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={closePanels}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-hidden">
                {openDocumentId && <DocumentViewerPanel docId={openDocumentId} />}
                {openArchiveId && <ArchiveViewerPanel archiveId={openArchiveId} />}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
