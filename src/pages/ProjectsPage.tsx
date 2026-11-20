import { useState, useEffect } from "react";
import { Plus, FolderOpen, Users, Search } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useProjects } from "@/contexts/ProjectsContext";
import { useAuth } from "@/contexts/AuthContext";
import { useHighlights } from "@/contexts/HighlightsContext";
import { CreateProjectDialog } from "@/components/projects/CreateProjectDialog";
import { formatDistanceToNow } from "date-fns";

export default function ProjectsPage() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [projectScope, setProjectScope] = useState<"all" | "shared">("all");
  const {
    projects,
    getProjectDocuments,
    getProjectFiles,
    getProjectLinkedDocuments,
    getProjectLinks,
    getProjectScreenshots,
    getProjectNotes,
  } = useProjects();
  const { getHighlightsForProject } = useHighlights();
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (location.state?.openCreateDialog) {
      setIsCreateDialogOpen(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const sortedProjects = [...projects]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .filter((project) => projectScope === "all" || project.userId !== user?.id)
    .filter((p) => p.title.toLowerCase().includes(search.toLowerCase()));

  const data = sortedProjects.map((p) => ({
    ...p,
    docCount: getProjectDocuments(p.id).length + getProjectLinkedDocuments(p.id).length,
    linkCount: getProjectLinks(p.id).length,
    fileCount: getProjectFiles(p.id).length + getProjectScreenshots(p.id).length,
    highlightsCount: getHighlightsForProject(p.id).length,
    notesCount: getProjectNotes(p.id).length,
  }));

  return (
    <div className="h-full overflow-y-auto px-6 pb-10 pt-12 md:px-12">
      <div className="mx-auto w-full max-w-[1394px] space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">Projects</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Keep research, sources, and notes together.
            </p>
          </div>
          <Button onClick={() => setIsCreateDialogOpen(true)} className="h-10 rounded-[10px] px-4">
            <Plus className="mr-2 h-4 w-4" />
            New project
          </Button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex h-10 items-center rounded-[10px] bg-muted p-1">
            <button
              type="button"
              onClick={() => setProjectScope("all")}
              aria-pressed={projectScope === "all"}
              className={`h-8 rounded-[8px] px-3 text-sm transition-colors ${projectScope === "all" ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              All projects
            </button>
            <button
              type="button"
              onClick={() => setProjectScope("shared")}
              aria-pressed={projectScope === "shared"}
              className={`h-8 rounded-[8px] px-3 text-sm transition-colors ${projectScope === "shared" ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              Shared with me
            </button>
          </div>
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search projects"
              className="h-10 rounded-[10px] bg-card pl-9"
            />
          </div>
        </div>

        {data.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {data.map((project) => (
              <button
                key={project.id}
                type="button"
                onClick={() => navigate(`/projects/${project.id}`)}
                className="group overflow-hidden rounded-[14px] border border-border bg-card text-left transition-colors hover:border-primary/30 hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {project.coverImageUrl ? (
                  <img
                    src={project.coverImageUrl}
                    alt=""
                    className="h-[132px] w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                ) : (
                  <div className="flex h-[132px] items-center justify-center bg-secondary">
                    <FolderOpen className="h-8 w-8 text-muted-foreground/70" />
                  </div>
                )}
                <div className="space-y-3 p-4">
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="line-clamp-1 text-base font-semibold">{project.title}</h2>
                      {project.userId !== user?.id && (
                        <Badge variant="secondary" className="shrink-0 gap-1 px-1.5 py-0 text-[10px]">
                          <Users className="h-3 w-3" />
                          Shared
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                      {project.description || "No description yet"}
                    </p>
                  </div>
                  <div className="flex items-end justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
                      <span>{project.docCount} docs</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.linkCount} links</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.fileCount} files</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.highlightsCount} highlights</span>
                      <span aria-hidden="true">·</span>
                      <span>{project.notesCount} notes</span>
                    </div>
                    <span className="shrink-0 whitespace-nowrap">
                      {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}
                    </span>
                  </div>
                </div>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setIsCreateDialogOpen(true)}
              className="flex min-h-[250px] flex-col items-center justify-center gap-3 rounded-[14px] border border-dashed border-border bg-background text-center transition-colors hover:border-primary/40 hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-primary">
                <Plus className="h-5 w-5" />
              </span>
              <span className="font-medium">Start a project</span>
              <span className="text-sm text-muted-foreground">Group chats, laws, and files</span>
            </button>
          </div>
        ) : (
          <div className="flex min-h-72 flex-col items-center justify-center rounded-[14px] border border-dashed border-border bg-card text-center">
            <FolderOpen className="mb-3 h-8 w-8 text-muted-foreground" />
            <h2 className="font-medium">{search ? "No projects match your search" : "No projects yet"}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {search ? "Try another search term." : "Create a project to group related research."}
            </p>
          </div>
        )}
      </div>

      <CreateProjectDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
      />
    </div>
  );
}
