import { useState, useEffect } from "react";
import { Plus, FolderOpen, FileText, Users, Archive, ArchiveRestore, Trash2 } from "lucide-react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useProjects } from "@/contexts/ProjectsContext";
import { useAuth } from "@/contexts/AuthContext";
import { useHighlights } from "@/contexts/HighlightsContext";
import { CreateProjectDialog } from "@/components/projects/CreateProjectDialog";
import { PageHeader } from "@/components/PageHeader";
import { StandardTable, type ColumnDef, type RowAction } from "@/components/standard-table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DeleteProjectDialog } from "@/components/projects/DeleteProjectDialog";
import { useProjectArchives } from "@/hooks/useProjectArchives";
import { onlyArchived, withoutArchived } from "@/lib/projectArchives";
import { formatDistanceToNow } from "date-fns";
import type { Project } from "@/contexts/ProjectsContext";
import { useNewUI } from "@/hooks/useNewUI";
import NewProjectsPage from "@/pages/new-ui/ProjectsPage";

function CurrentProjectsPage() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [search, setSearch] = useState("");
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
  const setView = (view: string) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (view === "archived") next.set("view", "archived");
        else next.delete("view");
        return next;
      },
      { replace: true }
    );

  useEffect(() => {
    if (location.state?.openCreateDialog) {
      setIsCreateDialogOpen(true);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  const sortedProjects = [...(showArchived ? archivedProjects : activeProjects)]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .filter((p) => p.title.toLowerCase().includes(search.toLowerCase()));

  const columns: ColumnDef<
    Project & {
      docCount: number;
      linkCount: number;
      fileCount: number;
      highlightsCount: number;
      notesCount: number;
    }
  >[] = [
    {
      id: "project",
      header: "Project",
      cell: (row) => (
        <div className="flex items-center gap-3">
          {row.coverImageUrl ? (
            <div className="h-10 w-14 flex-shrink-0 overflow-hidden rounded">
              <img src={row.coverImageUrl} alt={row.title} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="h-10 w-14 flex-shrink-0 rounded bg-muted flex items-center justify-center">
              <FileText className="h-4 w-4 text-muted-foreground" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm line-clamp-1">{row.title}</span>
              {row.userId !== user?.id && (
                <Badge variant="secondary" className="shrink-0 text-xs py-0 px-1.5 gap-1">
                  <Users className="h-3 w-3" />
                  Shared
                </Badge>
              )}
            </div>
            {row.description && (
              <div className="text-xs text-muted-foreground line-clamp-1">{row.description}</div>
            )}
          </div>
        </div>
      ),
    },
    {
      id: "doc",
      header: "Doc",
      className: "w-24",
      hideOnMobile: true,
      cell: (row) => <span className="text-sm text-muted-foreground">{row.docCount}</span>,
    },
    {
      id: "link",
      header: "Link",
      className: "w-24",
      hideOnMobile: true,
      cell: (row) => <span className="text-sm text-muted-foreground">{row.linkCount}</span>,
    },
    {
      id: "file",
      header: "File",
      className: "w-24",
      hideOnMobile: true,
      cell: (row) => <span className="text-sm text-muted-foreground">{row.fileCount}</span>,
    },
    {
      id: "highlights",
      header: "Highlights",
      className: "w-24",
      hideOnMobile: true,
      cell: (row) => <span className="text-sm text-muted-foreground">{row.highlightsCount}</span>,
    },
    {
      id: "notes",
      header: "Notes",
      className: "w-24",
      hideOnMobile: true,
      cell: (row) => <span className="text-sm text-muted-foreground">{row.notesCount}</span>,
    },
    {
      id: "updated",
      header: "Updated",
      className: "w-44",
      hideOnMobile: true,
      cell: (row) => (
        <span className="text-sm text-muted-foreground">
          {formatDistanceToNow(new Date(row.updatedAt), { addSuffix: true })}
        </span>
      ),
    },
  ];

  const data = sortedProjects.map((p) => ({
    ...p,
    docCount: getProjectDocuments(p.id).length + getProjectLinkedDocuments(p.id).length,
    linkCount: getProjectLinks(p.id).length,
    fileCount: getProjectFiles(p.id).length + getProjectScreenshots(p.id).length,
    highlightsCount: getHighlightsForProject(p.id).length,
    notesCount: getProjectNotes(p.id).length,
  }));

  type Row = (typeof data)[number];
  const actions: RowAction<Row>[] = [
    {
      label: "Archive",
      icon: Archive,
      onClick: (row) => archives.archive(row.id, row.title),
      hidden: (row) => !archives.ready || archives.isArchived(row.id),
    },
    {
      label: "Restore",
      icon: ArchiveRestore,
      onClick: (row) => archives.restore(row.id, row.title),
      hidden: (row) => !archives.isArchived(row.id),
    },
    {
      label: "Delete",
      icon: Trash2,
      variant: "destructive",
      onClick: (row) => setDeleteTarget(row),
      // Only the owner can delete, as inside the project.
      hidden: (row) => row.userId !== user?.id,
    },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Projects"
        subtitle="Organize your research and analysis"
        actions={
          <Button onClick={() => setIsCreateDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            New Project
          </Button>
        }
      />

      {archives.loadFailed && (
        <p role="status" className="text-sm text-muted-foreground">
          Your archived projects could not be loaded, so they show in this list for now. Reload the page to try again.
        </p>
      )}

      <StandardTable
        data={data}
        columns={columns}
        keyField="id"
        search={{ value: search, onChange: setSearch, placeholder: "Search projects..." }}
        headerActions={
          archives.ready && (
            <Tabs value={showArchived ? "archived" : "active"} onValueChange={setView}>
              <TabsList>
                <TabsTrigger value="active">Active ({activeProjects.length})</TabsTrigger>
                <TabsTrigger value="archived">Archived ({archivedProjects.length})</TabsTrigger>
              </TabsList>
            </Tabs>
          )
        }
        actions={actions}
        onRowClick={(row) => navigate(`/projects/${row.id}`)}
        emptyMessage={
          search
            ? "No projects match your search"
            : showArchived
              ? "No archived projects. Archive one from its ⋯ menu to hide it from this list."
              : archivedProjects.length > 0
                ? "No active projects. Your archived projects are in the Archived tab."
                : "No projects yet"
        }
        emptyIcon={FolderOpen}
        showViewToggle={false}
        // A link to the Archived tab waits for the archive list; it has nothing
        // right to show without it. Active does not wait: if the archive list is
        // slow or down, the projects still show at once.
        loading={wantsArchived && archives.loading}
      />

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

/** Shows the redesign (PIP-1561) while the New UI switch is on. */
export default function ProjectsPage() {
  const { enabled } = useNewUI();
  return enabled ? <NewProjectsPage /> : <CurrentProjectsPage />;
}
