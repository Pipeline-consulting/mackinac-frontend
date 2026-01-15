import { useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Plus, FileText, MoreHorizontal, Pencil, Trash2, Upload, Highlighter, Search, Library } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjects } from "@/contexts/ProjectsContext";
import { useHighlights } from "@/contexts/HighlightsContext";
import { DocumentCard } from "@/components/projects/DocumentCard";
import { CreateDocumentDialog } from "@/components/projects/CreateDocumentDialog";
import { ProjectFilesTab, ProjectFile, ProjectFilesTabRef } from "@/components/projects/ProjectFilesTab";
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
  const { getProject, getProjectDocuments, deleteProject } = useProjects();
  const { getHighlightsForProject } = useHighlights();
  
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("documents");
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
  const [highlightSearch, setHighlightSearch] = useState("");
  const [librarySearch, setLibrarySearch] = useState("");
  const filesTabRef = useRef<ProjectFilesTabRef>(null);

  const handleLibrarySearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (librarySearch.trim()) {
      navigate(`/library?search=${encodeURIComponent(librarySearch.trim())}`);
    }
  };

  const project = projectId ? getProject(projectId) : undefined;
  const documents = projectId ? getProjectDocuments(projectId) : [];
  const realHighlights = projectId ? getHighlightsForProject(projectId) : [];
  
  // Mock highlights for demo purposes - remove when connected to database
  const mockHighlights = [
    {
      id: "mock-1",
      documentId: "doc-1",
      text: "The area of insurance law continues to evolve with new regulatory requirements that impact how insurers must disclose policy terms to consumers.",
      note: "Important for compliance review",
      color: "green" as const,
      tags: ["insurance", "compliance"],
      projectId: projectId || null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    },
    {
      id: "mock-2",
      documentId: "doc-2",
      text: "Section 4.2.1 requires all licensed entities to maintain adequate capital reserves as defined by the regulatory framework established in 2024.",
      note: "",
      color: "blue" as const,
      tags: ["capital requirements", "licensing"],
      projectId: projectId || null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    },
    {
      id: "mock-3",
      documentId: "doc-3",
      text: "Consumer protection measures must be prominently displayed in all marketing materials distributed within the state jurisdiction.",
      note: "Need to verify with legal team",
      color: "yellow" as const,
      tags: ["consumer protection", "marketing"],
      projectId: projectId || null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    },
    {
      id: "mock-4",
      documentId: "doc-4",
      text: "Penalties for non-compliance may include fines up to $50,000 per violation and potential license revocation.",
      note: "High priority - discuss with stakeholders",
      color: "red" as const,
      tags: ["penalties", "enforcement"],
      projectId: projectId || null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    },
  ];
  
  const projectHighlights = realHighlights.length > 0 ? realHighlights : mockHighlights;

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

  return (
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
              {projectFiles.length > 0 && (
                <span className="text-xs bg-muted px-1.5 py-0.5 rounded-full">
                  {projectFiles.length}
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
            <form onSubmit={handleLibrarySearch} className="relative max-w-sm flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search in Library..."
                value={librarySearch}
                onChange={(e) => setLibrarySearch(e.target.value)}
                className="pl-9"
              />
            </form>
            <Button onClick={() => filesTabRef.current?.triggerFileInput()}>
              <Upload className="h-4 w-4 mr-2" />
              Add File
            </Button>
          </div>
          <ProjectFilesTab
            ref={filesTabRef}
            projectId={project.id}
            files={projectFiles}
            onFilesAdd={handleFilesAdd}
            onFileRemove={handleFileRemove}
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
                const colorClasses: Record<string, string> = {
                  green: "border-l-green-400/60 bg-green-50/50",
                  blue: "border-l-blue-400/60 bg-blue-50/50",
                  red: "border-l-red-400/60 bg-red-50/50",
                  purple: "border-l-purple-400/60 bg-purple-50/50",
                  yellow: "border-l-yellow-400/60 bg-yellow-50/50",
                };
                return (
                  <div
                    key={highlight.id}
                    className={cn(
                      "p-4 rounded-lg border-l-4 border-y-0 border-r-0",
                      colorClasses[highlight.color]
                    )}
                  >
                    <p className="text-sm text-foreground mb-2 line-clamp-3">
                      "{highlight.text}"
                    </p>
                    {highlight.note && (
                      <p className="text-xs text-muted-foreground mb-2">
                        {highlight.note}
                      </p>
                    )}
                    <div className="flex items-center justify-between">
                      <div className="flex flex-wrap gap-1">
                        {highlight.tags.map((tag) => (
                          <span
                            key={tag}
                            className="text-xs bg-muted px-2 py-0.5 rounded-full"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {formatDistanceToNow(new Date(highlight.createdAt), { addSuffix: true })}
                      </span>
                    </div>
                  </div>
                );
              })}
              </div>
            );
          })()}
        </TabsContent>
      </Tabs>

      {/* Create Document Dialog */}
      <CreateDocumentDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
        projectId={project.id}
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
  );
}
