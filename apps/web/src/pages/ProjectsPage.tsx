import { useState, useEffect } from "react";
import { Plus, FolderOpen, FileText, Users } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useProjects } from "@/contexts/ProjectsContext";
import { useAuth } from "@/contexts/AuthContext";
import { CreateProjectDialog } from "@/components/projects/CreateProjectDialog";
import { PageHeader } from "@/components/PageHeader";
import { StandardTable, type ColumnDef } from "@/components/standard-table";
import { formatDistanceToNow } from "date-fns";
import type { Project } from "@/contexts/ProjectsContext";

export default function ProjectsPage() {
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { projects, getProjectDocuments } = useProjects();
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
    .filter((p) => p.title.toLowerCase().includes(search.toLowerCase()));

  const columns: ColumnDef<Project & { documentCount: number }>[] = [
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
      id: "documents",
      header: "Documents",
      className: "w-36",
      hideOnMobile: true,
      cell: (row) => (
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <FileText className="h-4 w-4" />
          {row.documentCount} {row.documentCount === 1 ? "document" : "documents"}
        </div>
      ),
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
    documentCount: getProjectDocuments(p.id).length,
  }));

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

      <StandardTable
        data={data}
        columns={columns}
        keyField="id"
        search={{ value: search, onChange: setSearch, placeholder: "Search projects..." }}
        onRowClick={(row) => navigate(`/projects/${row.id}`)}
        emptyMessage="No projects yet"
        emptyIcon={FolderOpen}
        showViewToggle={false}
      />

      <CreateProjectDialog
        open={isCreateDialogOpen}
        onOpenChange={setIsCreateDialogOpen}
      />
    </div>
  );
}
