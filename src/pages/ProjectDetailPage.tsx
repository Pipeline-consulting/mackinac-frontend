import { useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, FileText, MoreHorizontal, Pencil, Trash2, Highlighter, Search, ExternalLink, X, Archive, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjects, LinkedDocument, ProjectNote } from "@/contexts/ProjectsContext";
import { useHighlights, Highlight } from "@/contexts/HighlightsContext";
import { DocumentCard } from "@/components/projects/DocumentCard";
import { CreateDocumentDialog } from "@/components/projects/CreateDocumentDialog";
import { ProjectFilesTab, ProjectFile, ProjectFilesTabRef } from "@/components/projects/ProjectFilesTab";
import { ProjectNotesTab } from "@/components/projects/ProjectNotesTab";
import { AddFileDialog } from "@/components/projects/AddFileDialog";
import { DocumentViewerPanel } from "@/components/feed/DocumentViewerPanel";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";
import { NoteEditorPanel } from "@/components/projects/NoteEditorPanel";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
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
  } = useProjects();
  const { getHighlightsForProject } = useHighlights();
  
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isAddFileDialogOpen, setIsAddFileDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("documents");
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
  const [fileSearch, setFileSearch] = useState("");
  const [highlightSearch, setHighlightSearch] = useState("");
  const [noteSearch, setNoteSearch] = useState("");
  const [openDocumentId, setOpenDocumentId] = useState<string | null>(null);
  const [openArchiveId, setOpenArchiveId] = useState<string | null>(null);
  const [openNote, setOpenNote] = useState<ProjectNote | null>(null);
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const filesTabRef = useRef<ProjectFilesTabRef>(null);

  // Determine if any panel is open
  const isPanelOpen = openDocumentId || openArchiveId || openNote || isCreatingNote;
  
  const closePanels = () => {
    setOpenDocumentId(null);
    setOpenArchiveId(null);
    setOpenNote(null);
    setIsCreatingNote(false);
  };
  
  const handleOpenDocument = (docId: string) => {
    setOpenArchiveId(null);
    setOpenNote(null);
    setIsCreatingNote(false);
    setOpenDocumentId(docId);
  };
  
  const handleOpenArchive = (archiveId: string) => {
    setOpenDocumentId(null);
    setOpenNote(null);
    setIsCreatingNote(false);
    setOpenArchiveId(archiveId);
  };

  const handleOpenNote = (note: ProjectNote) => {
    setOpenDocumentId(null);
    setOpenArchiveId(null);
    setIsCreatingNote(false);
    setOpenNote(note);
  };

  const handleCreateNewNote = () => {
    setOpenDocumentId(null);
    setOpenArchiveId(null);
    setOpenNote(null);
    setIsCreatingNote(true);
  };

  const handleSaveNote = (title: string, content: string) => {
    if (!projectId) return;
    
    if (isCreatingNote) {
      createNote(projectId, title, content);
      toast.success("Note created");
    } else if (openNote) {
      updateNote(openNote.id, { title, content });
      toast.success("Note saved");
    }
    closePanels();
  };

  const handleDeleteNote = (noteId: string) => {
    deleteNote(noteId);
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
  const realHighlights = projectId ? getHighlightsForProject(projectId) : [];
  
  // Mock highlights for demo purposes - remove when connected to database
  const mockHighlights: Highlight[] = [
    {
      id: "mock-1",
      documentId: "doc-1",
      text: "The area of insurance law continues to evolve with new regulatory requirements that impact how insurers must disclose policy terms to consumers.",
      note: "Important for compliance review",
      color: "green",
      tags: ["insurance", "compliance"],
      projectId: projectId || null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
      sourceType: 'document',
    },
    {
      id: "mock-2",
      documentId: "doc-2",
      text: "Section 4.2.1 requires all licensed entities to maintain adequate capital reserves as defined by the regulatory framework established in 2024.",
      note: "",
      color: "blue",
      tags: ["capital requirements", "licensing"],
      projectId: projectId || null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
      sourceType: 'document',
    },
    {
      id: "mock-3",
      documentId: "conversation:conv_123456",
      text: "Consumer protection measures must be prominently displayed in all marketing materials distributed within the state jurisdiction.",
      note: "Need to verify with legal team",
      color: "yellow",
      tags: ["consumer protection", "marketing"],
      projectId: projectId || null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
      sourceType: 'conversation',
      conversationId: 'conv_123456',
    },
    {
      id: "mock-4",
      documentId: "doc-4",
      text: "Penalties for non-compliance may include fines up to $50,000 per violation and potential license revocation.",
      note: "High priority - discuss with stakeholders",
      color: "red",
      tags: ["penalties", "enforcement"],
      projectId: projectId || null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
      sourceType: 'document',
    },
  ];
  
  const projectHighlights: Highlight[] = realHighlights.length > 0 ? realHighlights : mockHighlights;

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

  const handleDeleteProject = () => {
    deleteProject(project.id);
    navigate("/projects");
  };

  const handleFilesAdd = (files: File[]) => {
    const newFiles: ProjectFile[] = files.map((file) => ({
      id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: file.name,
      type: file.type,
      size: file.size,
      uploadedAt: new Date().toISOString(),
    }));
    setProjectFiles((prev) => [...prev, ...newFiles]);
    toast.success(`${files.length} file${files.length !== 1 ? "s" : ""} uploaded`);
  };

  const handleFileRemove = (fileId: string) => {
    setProjectFiles((prev) => prev.filter((f) => f.id !== fileId));
    toast.success("File removed");
  };

  const handleUrlAdd = (url: string, title: string): string => {
    if (projectId) {
      const linkId = addProjectLink(projectId, url, title); // Added without archiveId, status is 'pending'
      return linkId;
    }
    return '';
  };

  const handleUrlArchiveComplete = (linkId: string, archiveId: string, title?: string) => {
    updateProjectLink(linkId, { archiveId, archiveStatus: 'success' });
  };

  const handleUrlArchiveFailed = (linkId: string) => {
    updateProjectLink(linkId, { archiveStatus: 'failed' });
  };

  const handleLibraryDocumentAdd = (doc: Omit<LinkedDocument, 'id' | 'projectId' | 'linkedAt'>) => {
    if (projectId) {
      addLinkedDocument(projectId, doc);
      toast.success("Document linked");
    }
  };

  return (
    <div className="flex h-[calc(100vh-4rem)]">
      {/* Main Content Panel */}
      <div className={cn(
        "transition-all duration-300 overflow-auto",
        isPanelOpen ? "w-1/2" : "w-full"
      )}>
        <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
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

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon">
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => navigate(`/projects/${project.id}/edit`)}>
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
              {(projectFiles.length + linkedDocuments.length + projectLinks.length) > 0 && (
                <span className="text-xs bg-muted px-1.5 py-0.5 rounded-full">
                  {projectFiles.length + linkedDocuments.length + projectLinks.length}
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
          {(() => {
            const filteredHighlights = projectHighlights.filter((h) =>
              h.text.toLowerCase().includes(highlightSearch.toLowerCase())
            );
            
            if (projectHighlights.length === 0) {
              return (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Highlighter className="h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium text-foreground mb-1">
                    No highlights yet
                  </h3>
                  <p className="text-muted-foreground text-sm max-w-sm">
                    Highlights from regulations linked to this project will appear here.
                  </p>
                </div>
              );
            }
            
            if (filteredHighlights.length === 0) {
              return (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Search className="h-12 w-12 text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium text-foreground mb-1">
                    No matches found
                  </h3>
                  <p className="text-muted-foreground text-sm max-w-sm">
                    Try a different search term.
                  </p>
                </div>
              );
            }
            
            return (
              <div className="space-y-3">
                {filteredHighlights.map((highlight) => {
                const dotColors: Record<string, string> = {
                  green: "bg-green-500",
                  blue: "bg-blue-500",
                  red: "bg-red-500",
                  purple: "bg-purple-500",
                  yellow: "bg-yellow-500",
                };
                
                // Check if this is a conversation highlight
                const isConversationHighlight = highlight.sourceType === 'conversation' || 
                  highlight.documentId?.startsWith('conversation:') ||
                  !!highlight.conversationId;
                
                const handleOpenSource = () => {
                  if (isConversationHighlight) {
                    // Navigate to the conversation
                    const convId = highlight.conversationId || highlight.documentId?.replace('conversation:', '');
                    if (convId) {
                      navigate(`/chat?conversation=${convId}`);
                    }
                  } else {
                    // Open document in split view
                    handleOpenDocument(highlight.documentId);
                  }
                };
                
                return (
                  <div
                    key={highlight.id}
                    className="p-4 rounded-lg bg-background border border-border/50 hover:border-border transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 flex-1 min-w-0">
                        <div className={cn("w-2.5 h-2.5 rounded-full mt-1.5 shrink-0", dotColors[highlight.color])} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-foreground mb-2 line-clamp-3">
                            "{highlight.text}"
                          </p>
                          {highlight.note && (
                            <p className="text-xs text-muted-foreground mb-2">
                              {highlight.note}
                            </p>
                          )}
                          <div className="flex items-center gap-2 flex-wrap">
                            {isConversationHighlight && (
                              <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                                Chat
                              </span>
                            )}
                            {highlight.tags.map((tag) => (
                              <span
                                key={tag}
                                className="text-xs bg-muted px-2 py-0.5 rounded-full"
                              >
                                {tag}
                              </span>
                            ))}
                            <span className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(highlight.createdAt), { addSuffix: true })}
                            </span>
                          </div>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 shrink-0"
                        onClick={handleOpenSource}
                        title={isConversationHighlight ? "Open conversation" : "Open document"}
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
              </div>
            );
          })()}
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

      {/* Viewer Panel - for documents, archives, and notes */}
      {isPanelOpen && (
        <div className="w-1/2 border-l border-border flex flex-col">
          {/* Note Editor has its own header */}
          {(openNote || isCreatingNote) ? (
            <NoteEditorPanel
              note={openNote}
              isNew={isCreatingNote}
              onSave={handleSaveNote}
              onClose={closePanels}
            />
          ) : (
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
