import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  File,
  FileText,
  Highlighter,
  Image,
  Link2,
  Loader2,
  NotebookPen,
  Scale,
  Trash2,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import { LinkedDocument, ProjectFile, ProjectLink, ProjectNote, ScreenshotFile } from "@/contexts/ProjectsContext";
import type { Highlight } from "@/contexts/HighlightsContext";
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
import { StandardTable, type ColumnDef, type RowAction } from "@/components/standard-table";
import { toast } from "sonner";

type ResourceRow =
  | { resourceType: "linkedDocument"; id: string; createdAt: string; data: LinkedDocument }
  | { resourceType: "link"; id: string; createdAt: string; data: ProjectLink }
  | { resourceType: "file"; id: string; createdAt: string; data: ProjectFile }
  | { resourceType: "screenshot"; id: string; createdAt: string; data: ScreenshotFile }
  | { resourceType: "note"; id: string; createdAt: string; data: ProjectNote }
  | { resourceType: "highlight"; id: string; createdAt: string; data: Highlight };

type DeleteTarget = {
  id: string;
  label: string;
  resourceType: "linkedDocument" | "link" | "file" | "note" | "highlight";
};

type ResourceTypeFilter = "all" | "link" | "screenshot" | "highlight" | "note";

interface ProjectResourcesTabProps {
  files: ProjectFile[];
  screenshots: ScreenshotFile[];
  linkedDocuments: LinkedDocument[];
  projectLinks: ProjectLink[];
  notes: ProjectNote[];
  highlights: Highlight[];
  searchQuery: string;
  resourceTypeFilter?: ResourceTypeFilter;
  currentPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onLinkedDocumentView: (docId: string) => void;
  onArchiveView?: (archiveId: string) => void;
  onFileDownload: (fileId: string) => void;
  onFileImageOpen: (file: ProjectFile) => void;
  onScreenshotOpen: (screenshot: ScreenshotFile) => void;
  onNoteOpen: (note: ProjectNote) => void;
  onHighlightOpen: (highlight: Highlight) => void;
  onLinkedDocumentRemove: (id: string) => void;
  onProjectLinkRemove: (id: string) => void;
  onFileRemove: (id: string) => void;
  onNoteDelete: (id: string) => void;
  onHighlightDelete: (id: string) => void;
  onPdfFileOpen: (file: ProjectFile) => void;
}


function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const kb = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(kb));
  return `${parseFloat((bytes / Math.pow(kb, i)).toFixed(2))} ${sizes[i]}`;
}

function truncateValue(value: string, maxLength = 80): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 3)}...`;
}

function getDeleteLabel(row: ResourceRow): string {
  if (row.resourceType === "highlight") return truncateValue(row.data.text, 50);
  if (row.resourceType === "file" || row.resourceType === "screenshot") return row.data.name;
  return row.data.title || "resource";
}

function isImageFile(file: ProjectFile): boolean {
  return file.type.toLowerCase().includes("image") || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name);
}

function isPdfFile(file: ProjectFile): boolean {
  return file.type.toLowerCase().includes("pdf") || file.name.toLowerCase().endsWith(".pdf");
}

function matchesSearch(row: ResourceRow, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  if (row.resourceType === "linkedDocument") return row.data.title.toLowerCase().includes(normalizedQuery) || row.data.description.toLowerCase().includes(normalizedQuery);
  if (row.resourceType === "link") return row.data.title.toLowerCase().includes(normalizedQuery) || row.data.url.toLowerCase().includes(normalizedQuery);
  if (row.resourceType === "file") return row.data.name.toLowerCase().includes(normalizedQuery);
  if (row.resourceType === "screenshot") return row.data.name.toLowerCase().includes(normalizedQuery) || (row.data.sourceUrl || "").toLowerCase().includes(normalizedQuery);
  if (row.resourceType === "note") return row.data.title.toLowerCase().includes(normalizedQuery) || row.data.content.toLowerCase().includes(normalizedQuery);
  return row.data.text.toLowerCase().includes(normalizedQuery) || row.data.note.toLowerCase().includes(normalizedQuery) || row.data.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery));
}

function matchesResourceTypeFilter(row: ResourceRow, filter: ResourceTypeFilter): boolean {
  if (filter === "all") return true;
  return row.resourceType === filter;
}

function ResourceCell({ row }: { row: ResourceRow }) {
  const rowIsLinkPending = row.resourceType === "link" && row.data.archiveStatus === "pending";

  const icon = (() => {
    if (row.resourceType === "linkedDocument") return row.data.sourceType === "mcl" ? <Scale className="h-4 w-4 text-primary shrink-0" /> : <FileText className="h-4 w-4 text-muted-foreground shrink-0" />;
    if (row.resourceType === "link") return rowIsLinkPending ? <Loader2 className="h-4 w-4 text-muted-foreground animate-spin shrink-0" /> : <Link2 className="h-4 w-4 text-muted-foreground shrink-0" />;
    if (row.resourceType === "file") return <File className="h-4 w-4 text-muted-foreground shrink-0" />;
    if (row.resourceType === "screenshot") return <Image className="h-4 w-4 text-muted-foreground shrink-0" />;
    if (row.resourceType === "note") return <NotebookPen className="h-4 w-4 text-muted-foreground shrink-0" />;
    return <Highlighter className="h-4 w-4 text-muted-foreground shrink-0" />;
  })();

  const title = (() => {
    if (row.resourceType === "linkedDocument") return row.data.title;
    if (row.resourceType === "link") return row.data.title;
    if (row.resourceType === "file") return row.data.name;
    if (row.resourceType === "screenshot") return row.data.name;
    if (row.resourceType === "note") return row.data.title || "Untitled Note";
    return `"${truncateValue(row.data.text, 80)}"`;
  })();

  const subtitle = (() => {
    if (row.resourceType === "linkedDocument") return row.data.description || null;
    if (row.resourceType === "link") return truncateValue(row.data.url);
    if (row.resourceType === "file") return (
      <span className="flex items-center gap-2">
        {formatFileSize(row.data.size)}
        {row.data.aiText && <span className="inline-flex items-center gap-1 text-primary"><Sparkles className="h-3 w-3" />AI Text</span>}
      </span>
    );
    if (row.resourceType === "screenshot") return row.data.sourceUrl ? truncateValue(row.data.sourceUrl) : null;
    if (row.resourceType === "note") return row.data.content || "No content";
    return row.data.note || row.data.tags.join(", ") || null;
  })();

  return (
    <div className="flex items-center gap-3 min-w-0">
      {icon}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate leading-tight">{title}</p>
        {subtitle && <p className="text-xs text-muted-foreground truncate leading-tight mt-0.5">{typeof subtitle === "string" ? subtitle : subtitle}</p>}
        <p className="text-[11px] text-muted-foreground/70 mt-0.5">
          {formatDistanceToNow(new Date(row.createdAt), { addSuffix: true })}
        </p>
      </div>
    </div>
  );
}

export function ProjectResourcesTab({
  files,
  screenshots,
  linkedDocuments,
  projectLinks,
  notes,
  highlights,
  searchQuery,
  resourceTypeFilter = "all",
  currentPage,
  pageSize,
  onPageChange,
  onLinkedDocumentView,
  onArchiveView,
  onFileDownload,
  onFileImageOpen,
  onScreenshotOpen,
  onNoteOpen,
  onHighlightOpen,
  onLinkedDocumentRemove,
  onProjectLinkRemove,
  onFileRemove,
  onNoteDelete,
  onHighlightDelete,
  onPdfFileOpen,
}: ProjectResourcesTabProps) {
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const sortedResources = useMemo(() => {
    const resources: ResourceRow[] = [
      ...linkedDocuments.map((item) => ({ resourceType: "linkedDocument" as const, id: item.id, createdAt: item.linkedAt, data: item })),
      ...projectLinks.map((item) => ({ resourceType: "link" as const, id: item.id, createdAt: item.addedAt, data: item })),
      ...files.map((item) => ({ resourceType: "file" as const, id: item.id, createdAt: item.createdAt, data: item })),
      ...screenshots.map((item) => ({ resourceType: "screenshot" as const, id: item.id, createdAt: item.createdAt, data: item })),
      ...notes.map((item) => ({ resourceType: "note" as const, id: item.id, createdAt: item.updatedAt, data: item })),
      ...highlights.map((item) => ({ resourceType: "highlight" as const, id: item.id, createdAt: item.createdAt, data: item })),
    ];
    return resources
      .filter((row) => matchesResourceTypeFilter(row, resourceTypeFilter))
      .filter((row) => matchesSearch(row, normalizedQuery))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [files, highlights, linkedDocuments, notes, normalizedQuery, projectLinks, resourceTypeFilter, screenshots]);

  const totalPages = Math.max(1, Math.ceil(sortedResources.length / pageSize));
  const current = Math.min(Math.max(currentPage, 1), totalPages);
  const paginatedResources = sortedResources.slice((current - 1) * pageSize, current * pageSize);

  const openResource = (row: ResourceRow) => {
    if (row.resourceType === "linkedDocument") { onLinkedDocumentView(row.data.docId); return; }
    if (row.resourceType === "link") {
      if (row.data.archiveStatus === "pending") { toast.message("Archive is still processing"); return; }
      if (row.data.archiveId && onArchiveView) { onArchiveView(row.data.archiveId); } else { toast.error("No archived content available for this link yet"); }
      return;
    }
    if (row.resourceType === "file") { isImageFile(row.data) ? onFileImageOpen(row.data) : isPdfFile(row.data) ? onPdfFileOpen(row.data) : onFileDownload(row.data.id); return; }
    if (row.resourceType === "screenshot") { onScreenshotOpen(row.data); return; }
    if (row.resourceType === "note") { onNoteOpen(row.data); return; }
    onHighlightOpen(row.data);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.resourceType === "linkedDocument") onLinkedDocumentRemove(deleteTarget.id);
    if (deleteTarget.resourceType === "link") onProjectLinkRemove(deleteTarget.id);
    if (deleteTarget.resourceType === "file") onFileRemove(deleteTarget.id);
    if (deleteTarget.resourceType === "note") onNoteDelete(deleteTarget.id);
    if (deleteTarget.resourceType === "highlight") onHighlightDelete(deleteTarget.id);
    setDeleteTarget(null);
  };

  const columns: ColumnDef<ResourceRow>[] = [
    {
      id: "resource",
      header: "Resource",
      cell: (row) => <ResourceCell row={row} />,
    },
  ];

  const actions: RowAction<ResourceRow>[] = [
    {
      label: "Go to Link",
      icon: ExternalLink,
      onClick: (row) => { if (row.resourceType === "link") window.open(row.data.url, "_blank", "noopener,noreferrer"); },
      hidden: (row) => row.resourceType !== "link",
    },
    {
      label: "Delete",
      icon: Trash2,
      variant: "destructive",
      onClick: (row) => {
        setDeleteTarget({ id: row.id, resourceType: row.resourceType as DeleteTarget["resourceType"], label: getDeleteLabel(row) });
      },
      hidden: (row) => row.resourceType === "screenshot",
    },
  ];

  return (
    <>
      <StandardTable
        data={paginatedResources}
        columns={columns}
        keyField="id"
        onRowClick={(row) => row.resourceType !== "link" || row.data.archiveStatus !== "pending" ? openResource(row) : undefined}
        actions={actions}
        pagination={totalPages > 1 ? {
          currentPage: current,
          totalPages,
          totalCount: sortedResources.length,
          itemsPerPage: pageSize,
          onPageChange,
        } : undefined}
        emptyMessage="No resources yet"
        emptyIcon={FileText}
        showViewToggle={false}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete resource?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove <strong>{deleteTarget?.label}</strong> from this project.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
