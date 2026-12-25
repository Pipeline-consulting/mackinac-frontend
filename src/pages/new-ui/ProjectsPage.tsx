import { useState, useEffect } from "react";
import { Plus, FolderOpen, Users, Search, Archive, ArchiveRestore, Trash2, MoreHorizontal } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useProjects } from "@/contexts/ProjectsContext";
import { useAuth } from "@/contexts/AuthContext";
import { useHighlights } from "@/contexts/HighlightsContext";
import { CreateProjectDialog } from "@/components/projects/CreateProjectDialog";
import { DeleteProjectDialog } from "@/components/projects/DeleteProjectDialog";
import { useProjectArchives } from "@/hooks/useProjectArchives";
import { onlyArchived, withoutArchived } from "@/lib/projectArchives";
import { formatDistanceToNow } from "date-fns";
import type { Project } from "@/contexts/ProjectsContext";

const scopeTabClass = (active: boolean) =>
  `h-8 rounded-[8px] px-3 text-sm transition-colors ${active ? "bg-card font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`;

export default function ProjectsPage() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [projectScope, setProjectScope] = useState<"all" | "shared">("all");
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const {
    projects,
    deleteProject,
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
  // Archived projects are per person and sit in their own tab (PIP-1636).
  const archives = useProjectArchives();
  const [searchParams, setSearchParams] = useSearchParams();
  const wantsArchived = searchParams.get("view") === "archived";
  const showArchived = archives.ready && wantsArchived;
  const activeProjects = withoutArchived(projects, archives.archivedIds);
  const archivedProjects = onlyArchived(projects, archives.archivedIds);
  const setView = (view: "active" | "archived") =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (view === "archived") next.set("view", "archived");
        else next.delete("view");
        return next;
      },
      { replace: true }
    );
  const showScope = (scope: "all" | "shared") => {
    setProjectScope(scope);
    setView("active");
  };

  useEffect(() => {
    if (location.state?.openCreateDialog) {
      setIsCreateDialogOpen(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const sortedProjects = [...(showArchived ? archivedProjects : activeProjects)]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    // The Archived tab lists every archived project, shared or not.
    .filter((project) => showArchived || projectScope === "all" || project.userId !== user?.id)
    .filter((p) => p.title.toLowerCase().includes(search.toLowerCase()));

  const data = sortedProjects.map((p) => ({
    ...p,
    docCount: getProjectDocuments(p.id).length + getProjectLinkedDocuments(p.id).length,
    linkCount: getProjectLinks(p.id).length,
    fileCount: getProjectFiles(p.id).length + getProjectScreenshots(p.id).length,
    highlightsCount: getHighlightsForProject(p.id).length,
    notesCount: getProjectNotes(p.id).length,
  }));

  // A link to the Archived tab waits for the archive list; it has nothing
  // right to show without it. Active does not wait: if the archive list is
  // slow or down, the projects still show at once.
  const loading = wantsArchived && archives.loading;

  const emptyTitle = search
    ? "No projects match your search"
    : showArchived
      ? "No archived projects"
      : archivedProjects.length > 0 && projectScope === "all"
        ? "No active projects"
        : "No projects yet";
  const emptyHint = search
    ? "Try another search term."
    : showArchived
      ? "Archive one from its ⋯ menu to hide it from this list."
      : archivedProjects.length > 0 && projectScope === "all"
        ? "Your archived projects are in the Archived tab."
        : "Create a project to group related research.";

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

        {archives.loadFailed && (
          <p role="status" className="text-sm text-muted-foreground">
            Your archived projects could not be loaded, so they show in this list for now. Reload the page to try again.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex h-10 items-center rounded-[10px] bg-muted p-1">
            <button
              type="button"
              onClick={() => showScope("all")}
              aria-pressed={!showArchived && projectScope === "all"}
              className={scopeTabClass(!showArchived && projectScope === "all")}
            >
              All projects
            </button>
            <button
              type="button"
              onClick={() => showScope("shared")}
              aria-pressed={!showArchived && projectScope === "shared"}
              className={scopeTabClass(!showArchived && projectScope === "shared")}
            >
              Shared with me
            </button>
            {archives.ready && (
              <button
                type="button"
                onClick={() => setView("archived")}
                aria-pressed={showArchived}
                className={scopeTabClass(showArchived)}
              >
                Archived ({archivedProjects.length})
              </button>
            )}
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

        {loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-[250px] rounded-[14px]" />
            ))}
          </div>
        ) : data.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {data.map((project) => {
              const isOwner = project.userId === user?.id;
              const isArchived = archives.isArchived(project.id);
              const canArchive = archives.ready && !isArchived;
              return (
                // The menu sits beside the card's button, not inside it: a button cannot hold another.
                <div
                  key={project.id}
                  className="group relative overflow-hidden rounded-[14px] border border-border bg-card transition-colors hover:border-primary/30 hover:bg-muted/20"
                >
                  <button
                    type="button"
                    onClick={() => navigate(`/projects/${project.id}`)}
                    className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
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
                          {!isOwner && (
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

                  {(canArchive || isArchived || isOwner) && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon"
                          aria-label={`Actions for ${project.title}`}
                          className="absolute right-2 top-2 h-8 w-8 rounded-[8px] bg-card/90 shadow-sm hover:bg-card"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {canArchive && (
                          <DropdownMenuItem onClick={() => archives.archive(project.id, project.title)}>
                            <Archive className="mr-2 h-4 w-4" />
                            Archive
                          </DropdownMenuItem>
                        )}
                        {isArchived && (
                          <DropdownMenuItem onClick={() => archives.restore(project.id, project.title)}>
                            <ArchiveRestore className="mr-2 h-4 w-4" />
                            Restore
                          </DropdownMenuItem>
                        )}
                        {/* Only the owner can delete, as inside the project. */}
                        {isOwner && (
                          <DropdownMenuItem
                            onClick={() => setDeleteTarget(project)}
                            className="text-destructive focus:text-destructive"
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              );
            })}

            {!showArchived && (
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
            )}
          </div>
        ) : (
          <div className="flex min-h-72 flex-col items-center justify-center rounded-[14px] border border-dashed border-border bg-card text-center">
            <FolderOpen className="mb-3 h-8 w-8 text-muted-foreground" />
            <h2 className="font-medium">{emptyTitle}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{emptyHint}</p>
          </div>
        )}
      </div>

      <CreateProjectDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
      />

      <DeleteProjectDialog
        project={deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) void deleteProject(deleteTarget.id);
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
