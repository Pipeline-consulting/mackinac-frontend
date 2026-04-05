import { useMemo, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  File,
  FileText,
  Highlighter,
  Image,
  Link2,
  Loader2,
  MoreHorizontal,
  NotebookPen,
  Scale,
  Trash2,
  ExternalLink,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { LinkedDocument, ProjectFile, ProjectLink, ProjectNote, ScreenshotFile } from "@/contexts/ProjectsContext";
import type { Highlight } from "@/contexts/HighlightsContext";
import { Button } from "@/components/ui/button";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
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
}

function getFileTypeLabel(type: string): string {
  const normalizedType = type.toLowerCase();
  if (normalizedType.includes("pdf")) return "PDF";
  if (normalizedType.includes("spreadsheet") || normalizedType.includes("excel") || normalizedType.includes("xls")) return "XLS";
  if (normalizedType.includes("csv")) return "CSV";
  if (normalizedType.includes("word") || normalizedType.includes("docx")) return "DOC";
  if (normalizedType.includes("text") || normalizedType.includes("plain")) return "TXT";
  if (normalizedType.includes("markdown")) return "MD";
  if (normalizedType.includes("image")) return "IMG";
  return "FILE";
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

function getResourceTypeLabel(type: ResourceRow["resourceType"]): string {
  if (type === "linkedDocument") return "Document";
  if (type === "link") return "Link";
  if (type === "file") return "File";
  if (type === "screenshot") return "Screenshot";
  if (type === "note") return "Note";
  return "Highlight";
}

function matchesSearch(row: ResourceRow, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;

  if (row.resourceType === "linkedDocument") {
    return (
      row.data.title.toLowerCase().includes(normalizedQuery) ||
      row.data.description.toLowerCase().includes(normalizedQuery)
    );
  }

  if (row.resourceType === "link") {
    return (
      row.data.title.toLowerCase().includes(normalizedQuery) ||
      row.data.url.toLowerCase().includes(normalizedQuery)
    );
  }

  if (row.resourceType === "file") {
    return row.data.name.toLowerCase().includes(normalizedQuery);
  }

  if (row.resourceType === "screenshot") {
    return (
      row.data.name.toLowerCase().includes(normalizedQuery) ||
      (row.data.sourceUrl || "").toLowerCase().includes(normalizedQuery)
    );
  }

  if (row.resourceType === "note") {
    return (
      row.data.title.toLowerCase().includes(normalizedQuery) ||
      row.data.content.toLowerCase().includes(normalizedQuery)
    );
  }

  return (
    row.data.text.toLowerCase().includes(normalizedQuery) ||
    row.data.note.toLowerCase().includes(normalizedQuery) ||
    row.data.tags.some((tag) => tag.toLowerCase().includes(normalizedQuery))
  );
}

function matchesResourceTypeFilter(row: ResourceRow, filter: ResourceTypeFilter): boolean {
  if (filter === "all") return true;
  return row.resourceType === filter;
}

function getDeleteLabel(row: ResourceRow): string {
  if (row.resourceType === "highlight") return truncateValue(row.data.text, 50);
  if (row.resourceType === "file" || row.resourceType === "screenshot") return row.data.name;
  return row.data.title || "resource";
}

function isImageFile(file: ProjectFile): boolean {
  const byType = file.type.toLowerCase().includes("image");
  const byExtension = /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(file.name);
  return byType || byExtension;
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
}: ProjectResourcesTabProps) {
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const sortedResources = useMemo(() => {
    const resources: ResourceRow[] = [
      ...linkedDocuments.map((item) => ({
        resourceType: "linkedDocument" as const,
        id: item.id,
        createdAt: item.linkedAt,
        data: item,
      })),
      ...projectLinks.map((item) => ({
        resourceType: "link" as const,
        id: item.id,
        createdAt: item.addedAt,
        data: item,
      })),
      ...files.map((item) => ({
        resourceType: "file" as const,
        id: item.id,
        createdAt: item.createdAt,
        data: item,
      })),
      ...screenshots.map((item) => ({
        resourceType: "screenshot" as const,
        id: item.id,
        createdAt: item.createdAt,
        data: item,
      })),
      ...notes.map((item) => ({
        resourceType: "note" as const,
        id: item.id,
        createdAt: item.updatedAt,
        data: item,
      })),
      ...highlights.map((item) => ({
        resourceType: "highlight" as const,
        id: item.id,
        createdAt: item.createdAt,
        data: item,
      })),
    ];

    return resources
      .filter((row) => matchesResourceTypeFilter(row, resourceTypeFilter))
      .filter((row) => matchesSearch(row, normalizedQuery))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [files, highlights, linkedDocuments, notes, normalizedQuery, projectLinks, resourceTypeFilter, screenshots]);

  const totalPages = Math.max(1, Math.ceil(sortedResources.length / pageSize));
  const current = Math.min(Math.max(currentPage, 1), totalPages);
  const startIndex = (current - 1) * pageSize;
  const paginatedResources = sortedResources.slice(startIndex, startIndex + pageSize);

  const openResource = (row: ResourceRow) => {
    if (row.resourceType === "linkedDocument") {
      onLinkedDocumentView(row.data.docId);
      return;
    }

    if (row.resourceType === "link") {
      const isPending = row.data.archiveStatus === "pending";
      if (isPending) {
        toast.message("Archive is still processing");
        return;
      }
      if (row.data.archiveId && onArchiveView) {
        onArchiveView(row.data.archiveId);
      } else {
        toast.error("No archived content available for this link yet");
      }
      return;
    }

    if (row.resourceType === "file") {
      if (isImageFile(row.data)) {
        onFileImageOpen(row.data);
        return;
      }
      onFileDownload(row.data.id);
      return;
    }

    if (row.resourceType === "screenshot") {
      onScreenshotOpen(row.data);
      return;
    }

    if (row.resourceType === "note") {
      onNoteOpen(row.data);
      return;
    }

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

  if (sortedResources.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
        <FileText className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">No resources yet</h3>
        <p className="text-muted-foreground text-center max-w-sm">
          Add files or notes, and link highlights to start building your resource library.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-border overflow-hidden divide-y divide-border">
        {paginatedResources.map((row) => {
          const rowIsLinkPending = row.resourceType === "link" && row.data.archiveStatus === "pending";

          const icon = (() => {
            if (row.resourceType === "linkedDocument") {
              return row.data.sourceType === "mcl"
                ? <Scale className="h-4 w-4 text-primary shrink-0" />
                : <FileText className="h-4 w-4 text-muted-foreground shrink-0" />;
            }
            if (row.resourceType === "link") {
              return rowIsLinkPending
                ? <Loader2 className="h-4 w-4 text-muted-foreground animate-spin shrink-0" />
                : <Link2 className="h-4 w-4 text-muted-foreground shrink-0" />;
            }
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
            if (row.resourceType === "file") {
              return (
                <span className="flex items-center gap-2">
                  {formatFileSize(row.data.size)}
                  {row.data.aiText && (
                    <span className="inline-flex items-center gap-1 text-primary">
                      <Sparkles className="h-3 w-3" />AI Text
                    </span>
                  )}
                </span>
              );
            }
            if (row.resourceType === "screenshot") return row.data.sourceUrl ? truncateValue(row.data.sourceUrl) : null;
            if (row.resourceType === "note") return row.data.content || "No content";
            return row.data.note || row.data.tags.join(", ") || null;
          })();

          return (
            <div
              key={`${row.resourceType}-${row.id}`}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 bg-white",
                !rowIsLinkPending && "cursor-pointer hover:bg-muted/40"
              )}
              onClick={() => !rowIsLinkPending && openResource(row)}
            >
              {icon}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate leading-tight">{title}</p>
                {subtitle && (
                  <p className="text-xs text-muted-foreground truncate leading-tight mt-0.5">{subtitle}</p>
                )}
                <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                  {formatDistanceToNow(new Date(row.createdAt), { addSuffix: true })}
                </p>
              </div>
              {(row.resourceType === "linkedDocument" ||
                row.resourceType === "link" ||
                row.resourceType === "file" ||
                row.resourceType === "note" ||
                row.resourceType === "highlight") && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {row.resourceType === "link" && (
                      <DropdownMenuItem
                        onClick={(e) => {
                          e.stopPropagation();
                          window.open(row.data.url, "_blank", "noopener,noreferrer");
                        }}
                      >
                        <ExternalLink className="h-4 w-4 mr-2" />
                        Go to Link
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget({ id: row.id, resourceType: row.resourceType, label: getDeleteLabel(row) });
                      }}
                    >
                      <Trash2 className="h-4 w-4 mr-2" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-center gap-1 pb-4">
        <button
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
          className="p-1.5 rounded hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
          <button
            key={page}
            onClick={() => onPageChange(page)}
            className={cn(
              "h-7 w-7 rounded text-xs font-medium transition-colors",
              page === current
                ? "bg-primary text-primary-foreground"
                : "hover:bg-muted text-muted-foreground"
            )}
          >
            {page}
          </button>
        ))}
        <button
          disabled={current >= totalPages}
          onClick={() => onPageChange(current + 1)}
          className="p-1.5 rounded hover:bg-muted disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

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
    </div>
  );
}
