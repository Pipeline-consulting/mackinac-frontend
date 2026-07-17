import { useMemo, useState, useRef, useEffect } from "react";
import {
  ChevronRight,
  File,
  FileText,
  FolderClosed,
  FolderOpen,
  Highlighter,
  Camera,
  Link2,
  Loader2,
  MoreHorizontal,
  Scale,
  Trash2,
  ExternalLink,
  Pencil,
  BookOpen,
} from "lucide-react";
import { LinkedDocument, ProjectFile, ProjectLink, ProjectNote, ScreenshotFile } from "@/contexts/ProjectsContext";
import type { ProjectDocument } from "@/contexts/ProjectsContext";
import type { Highlight } from "@/contexts/HighlightsContext";
import { BulkLinkSectionsDialog } from "@/components/projects/BulkLinkSectionsDialog";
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
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type FolderData = { id: string; name: string; parentId: string | null; createdAt: string };

type ResourceRow =
  | { resourceType: "document"; id: string; createdAt: string; data: ProjectDocument }
  | { resourceType: "linkedDocument"; id: string; createdAt: string; data: LinkedDocument }
  | { resourceType: "link"; id: string; createdAt: string; data: ProjectLink }
  | { resourceType: "file"; id: string; createdAt: string; data: ProjectFile }
  | { resourceType: "screenshot"; id: string; createdAt: string; data: ScreenshotFile }
  | { resourceType: "note"; id: string; createdAt: string; data: ProjectNote }
  | { resourceType: "highlight"; id: string; createdAt: string; data: Highlight };

type DeleteTarget =
  | { kind: "resource"; id: string; label: string; resourceType: ResourceRow["resourceType"] }
  | { kind: "folder"; id: string; label: string };

type ResourceTypeFilter = "all" | "document" | "link" | "screenshot" | "highlight" | "note";

interface ProjectResourcesTabProps {
  projectId: string;
  documents: ProjectDocument[];
  files: ProjectFile[];
  screenshots: ScreenshotFile[];
  linkedDocuments: LinkedDocument[];
  projectLinks: ProjectLink[];
  notes: ProjectNote[];
  highlights: Highlight[];
  searchQuery: string;
  resourceTypeFilter?: ResourceTypeFilter;
  newFolderTrigger?: number;
  onDocumentOpen: (doc: ProjectDocument) => void;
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
  onDocumentDelete: (id: string) => void;
  onNoteDelete: (id: string) => void;
  onHighlightDelete: (id: string) => void;
  onPdfFileOpen: (file: ProjectFile) => void;
}

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(!sameYear && { year: "2-digit" }) });
}

function typeLabel(row: ResourceRow): string {
  if (row.resourceType === "document") return "Doc";
  if (row.resourceType === "linkedDocument") {
    if (row.data.linkScope === "chapter") return "MCL Chapter";
    if (row.data.linkScope === "act") return "Public Act";
    return row.data.sourceType === "mcl" ? "MCL" : "MAC";
  }
  if (row.resourceType === "link") return "Link";
  if (row.resourceType === "file") return "File";
  if (row.resourceType === "screenshot") return "Img";
  if (row.resourceType === "note") return "Note";
  return "Highlight";
}

function rowLabel(row: ResourceRow): string {
  if (row.resourceType === "document") return row.data.title || "Untitled";
  if (row.resourceType === "linkedDocument") return row.data.title;
  if (row.resourceType === "link") return row.data.title;
  if (row.resourceType === "file") return row.data.name;
  if (row.resourceType === "screenshot") return row.data.name;
  if (row.resourceType === "note") return row.data.title || "Untitled Note";
  return row.data.text.slice(0, 80) + (row.data.text.length > 80 ? "…" : "");
}

function isImageFile(f: ProjectFile) { return f.type.toLowerCase().includes("image") || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(f.name); }
function isPdfFile(f: ProjectFile) { return f.type.toLowerCase().includes("pdf") || f.name.toLowerCase().endsWith(".pdf"); }

function matchesSearch(row: ResourceRow, q: string): boolean {
  if (!q) return true;
  if (row.resourceType === "document") return row.data.title.toLowerCase().includes(q) || row.data.content.toLowerCase().includes(q);
  if (row.resourceType === "linkedDocument") {
    return (
      row.data.title.toLowerCase().includes(q) ||
      row.data.description.toLowerCase().includes(q) ||
      (row.data.chapter || "").toLowerCase().includes(q) ||
      (row.data.actName || "").toLowerCase().includes(q)
    );
  }
  if (row.resourceType === "link") return row.data.title.toLowerCase().includes(q) || row.data.url.toLowerCase().includes(q);
  if (row.resourceType === "file") return row.data.name.toLowerCase().includes(q);
  if (row.resourceType === "screenshot") return row.data.name.toLowerCase().includes(q) || (row.data.sourceUrl || "").toLowerCase().includes(q);
  if (row.resourceType === "note") return row.data.title.toLowerCase().includes(q) || row.data.content.toLowerCase().includes(q);
  return row.data.text.toLowerCase().includes(q);
}

function ResourceIcon({ row }: { row: ResourceRow }) {
  const base = "h-3.5 w-3.5 shrink-0";
  if (row.resourceType === "document") return <FileText className={cn(base, "text-blue-400")} />;
  if (row.resourceType === "linkedDocument") {
    if (row.data.linkScope === "chapter" || row.data.linkScope === "act") {
      return <BookOpen className={cn(base, "text-violet-400")} />;
    }
    return row.data.sourceType === "mcl" ? <Scale className={cn(base, "text-violet-400")} /> : <Scale className={cn(base, "text-violet-300")} />;
  }
  if (row.resourceType === "link") return row.data.archiveStatus === "pending" ? <Loader2 className={cn(base, "text-cyan-400 animate-spin")} /> : <Link2 className={cn(base, "text-cyan-400")} />;
  if (row.resourceType === "file") return <File className={cn(base, "text-orange-400")} />;
  if (row.resourceType === "screenshot") return <Camera className={cn(base, "text-pink-400")} />;
  if (row.resourceType === "note") return <FileText className={cn(base, "text-amber-400")} />;
  return <Highlighter className={cn(base, "text-emerald-500")} />;
}

function useFolders(projectId: string) {
  const fKey = `rf-${projectId}`;
  const aKey = `ra-${projectId}`;

  const [folders, setFolders] = useState<FolderData[]>(() => {
    try { return JSON.parse(localStorage.getItem(fKey) || "[]"); } catch { return []; }
  });
  const [assignments, setAssignments] = useState<Record<string, string | null>>(() => {
    try { return JSON.parse(localStorage.getItem(aKey) || "{}"); } catch { return {}; }
  });

  const saveFolders = (next: FolderData[]) => { setFolders(next); localStorage.setItem(fKey, JSON.stringify(next)); };
  const saveAssignments = (next: Record<string, string | null>) => { setAssignments(next); localStorage.setItem(aKey, JSON.stringify(next)); };

  const createFolder = (name: string, parentId: string | null = null): string => {
    const id = `folder-${Date.now()}`;
    saveFolders([...folders, { id, name, parentId, createdAt: new Date().toISOString() }]);
    return id;
  };
  const renameFolder = (id: string, name: string) => saveFolders(folders.map(f => f.id === id ? { ...f, name } : f));
  const deleteFolder = (id: string) => {
    const parent = folders.find(f => f.id === id)?.parentId ?? null;
    saveFolders(folders.filter(f => f.id !== id).map(f => f.parentId === id ? { ...f, parentId: parent } : f));
    const next = { ...assignments };
    Object.keys(next).forEach(k => { if (next[k] === id) next[k] = null; });
    saveAssignments(next);
  };
  const assignItem = (itemId: string, folderId: string | null) => saveAssignments({ ...assignments, [itemId]: folderId ?? null });

  return { folders, assignments, createFolder, renameFolder, deleteFolder, assignItem };
}

export function ProjectResourcesTab({
  projectId,
  documents,
  files,
  screenshots,
  linkedDocuments,
  projectLinks,
  notes,
  highlights,
  searchQuery,
  resourceTypeFilter = "all",
  newFolderTrigger,
  onDocumentOpen,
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
  onDocumentDelete,
  onNoteDelete,
  onHighlightDelete,
  onPdfFileOpen,
}: ProjectResourcesTabProps) {
  const { folders, assignments, createFolder, renameFolder, deleteFolder, assignItem } = useFolders(projectId);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"type" | "date">("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [bulkLinkedDoc, setBulkLinkedDoc] = useState<LinkedDocument | null>(null);

  const toggleSort = (col: "type" | "date") => {
    if (sortBy === col) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortBy(col); setSortDir(col === "date" ? "desc" : "asc"); }
  };
  const renameInputRef = useRef<HTMLInputElement>(null);
  const normalizedQuery = searchQuery.trim().toLowerCase();

  useEffect(() => {
    if (renamingFolderId) renameInputRef.current?.focus();
  }, [renamingFolderId]);

  useEffect(() => {
    if (newFolderTrigger) startNewFolder();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newFolderTrigger]);

  const allResources = useMemo<ResourceRow[]>(() => [
    ...documents.map(d => ({ resourceType: "document" as const, id: d.id, createdAt: d.updatedAt, data: d })),
    ...linkedDocuments.map(d => ({ resourceType: "linkedDocument" as const, id: d.id, createdAt: d.linkedAt, data: d })),
    ...projectLinks.map(d => ({ resourceType: "link" as const, id: d.id, createdAt: d.addedAt, data: d })),
    ...files.map(d => ({ resourceType: "file" as const, id: d.id, createdAt: d.createdAt, data: d })),
    ...screenshots.map(d => ({ resourceType: "screenshot" as const, id: d.id, createdAt: d.createdAt, data: d })),
    ...notes.map(d => ({ resourceType: "note" as const, id: d.id, createdAt: d.updatedAt, data: d })),
    ...highlights.map(d => ({ resourceType: "highlight" as const, id: d.id, createdAt: d.createdAt, data: d })),
  ], [documents, files, highlights, linkedDocuments, notes, projectLinks, screenshots]);

  const filteredResources = useMemo(() => {
    const sorted = allResources
      .filter(r => resourceTypeFilter === "all" || r.resourceType === resourceTypeFilter)
      .filter(r => matchesSearch(r, normalizedQuery))
      .sort((a, b) => {
        if (sortBy === "type") {
          const diff = typeLabel(a).localeCompare(typeLabel(b));
          return sortDir === "asc" ? diff : -diff;
        }
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return sortDir === "asc" ? diff : -diff;
      });
    return sorted;
  }, [allResources, normalizedQuery, resourceTypeFilter, sortBy, sortDir]);

  const isFiltering = !!normalizedQuery || resourceTypeFilter !== "all";

  const openResource = (row: ResourceRow) => {
    if (row.resourceType === "document") { onDocumentOpen(row.data); return; }
    if (row.resourceType === "linkedDocument") {
      if (row.data.linkScope !== "section" || !row.data.docId) {
        setBulkLinkedDoc(row.data);
        return;
      }
      onLinkedDocumentView(row.data.docId);
      return;
    }
    if (row.resourceType === "link") {
      if (row.data.archiveStatus === "pending") { toast.message("Archive is still processing"); return; }
      if (row.data.archiveId && onArchiveView) { onArchiveView(row.data.archiveId); } else { toast.error("No archived content available"); }
      return;
    }
    if (row.resourceType === "file") { isImageFile(row.data) ? onFileImageOpen(row.data) : isPdfFile(row.data) ? onPdfFileOpen(row.data) : onFileDownload(row.data.id); return; }
    if (row.resourceType === "screenshot") { onScreenshotOpen(row.data); return; }
    if (row.resourceType === "note") { onNoteOpen(row.data); return; }
    onHighlightOpen(row.data);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === "folder") { deleteFolder(deleteTarget.id); }
    else {
      if (deleteTarget.resourceType === "document") onDocumentDelete(deleteTarget.id);
      else if (deleteTarget.resourceType === "linkedDocument") onLinkedDocumentRemove(deleteTarget.id);
      else if (deleteTarget.resourceType === "link") onProjectLinkRemove(deleteTarget.id);
      else if (deleteTarget.resourceType === "file") onFileRemove(deleteTarget.id);
      else if (deleteTarget.resourceType === "note") onNoteDelete(deleteTarget.id);
      else if (deleteTarget.resourceType === "highlight") onHighlightDelete(deleteTarget.id);
    }
    setDeleteTarget(null);
  };

  const commitRename = () => {
    if (renamingFolderId && renameValue.trim()) renameFolder(renamingFolderId, renameValue.trim());
    setRenamingFolderId(null);
  };

  const startNewFolder = () => {
    const id = createFolder("New Folder");
    setExpanded(prev => new Set([...prev, id]));
    setRenamingFolderId(id);
    setRenameValue("New Folder");
  };

  const toggleFolder = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const renderResourceRow = (row: ResourceRow, depth = 0) => {
    const label = rowLabel(row);
    const canDelete = row.resourceType !== "screenshot";
    const isLink = row.resourceType === "link";

    const menuItems = (
      <>
        {isLink && (
          <ContextMenuItem onClick={() => window.open((row.data as ProjectLink).url, "_blank", "noopener,noreferrer")}>
            <ExternalLink className="h-3.5 w-3.5 mr-2" /> Go to Link
          </ContextMenuItem>
        )}
        <ContextMenuSub>
          <ContextMenuSubTrigger>Add to folder</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem onClick={() => assignItem(row.id, null)}>(No folder)</ContextMenuItem>
            {folders.map(f => (
              <ContextMenuItem key={f.id} onClick={() => assignItem(row.id, f.id)}>{f.name}</ContextMenuItem>
            ))}
            {folders.length === 0 && <ContextMenuItem disabled>No folders yet</ContextMenuItem>}
          </ContextMenuSubContent>
        </ContextMenuSub>
        {(isLink || true) && canDelete && <ContextMenuSeparator />}
        {canDelete && (
          <ContextMenuItem
            className="text-destructive focus:text-destructive"
            onClick={() => setDeleteTarget({ kind: "resource", id: row.id, label, resourceType: row.resourceType })}
          >
            <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete
          </ContextMenuItem>
        )}
      </>
    );

    return (
      <ContextMenu key={row.id}>
        <ContextMenuTrigger asChild>
          <div
            draggable
            onDragStart={e => { e.dataTransfer.effectAllowed = "move"; setDraggingId(row.id); }}
            onDragEnd={() => { setDraggingId(null); setDragOverFolderId(null); }}
            className={cn(
              "group grid items-center h-7 px-2 hover:bg-muted/60 cursor-pointer text-xs rounded-sm",
              draggingId === row.id && "opacity-40"
            )}
            style={{ gridTemplateColumns: "minmax(0,1fr) 3rem 4.5rem 1.5rem" }}
            onClick={() => openResource(row)}
          >
            <div className="flex items-center gap-1 min-w-0 overflow-hidden" style={{ paddingLeft: `${depth * 16}px` }}>
              <span className="w-3.5 shrink-0" />
              <ResourceIcon row={row} />
              <span className="truncate ml-1">{label}</span>
            </div>
            <span className="text-right text-muted-foreground/60">{typeLabel(row)}</span>
            <span className="text-right text-muted-foreground/60">{formatDate(row.createdAt)}</span>
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={e => e.stopPropagation()}>
                <button className="flex items-center justify-center opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground rounded transition-opacity">
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="text-xs">
                {isLink && (
                  <DropdownMenuItem onClick={e => { e.stopPropagation(); window.open((row.data as ProjectLink).url, "_blank", "noopener,noreferrer"); }}>
                    <ExternalLink className="h-3.5 w-3.5 mr-2" /> Go to Link
                  </DropdownMenuItem>
                )}
                {folders.length > 0 && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger onClick={e => e.stopPropagation()}>Add to folder</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuItem onClick={e => { e.stopPropagation(); assignItem(row.id, null); }}>(No folder)</DropdownMenuItem>
                      {folders.map(f => (
                        <DropdownMenuItem key={f.id} onClick={e => { e.stopPropagation(); assignItem(row.id, f.id); }}>{f.name}</DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                {(isLink || folders.length > 0) && canDelete && <DropdownMenuSeparator />}
                {canDelete && (
                  <DropdownMenuItem
                    className="text-destructive focus:text-destructive"
                    onClick={e => { e.stopPropagation(); setDeleteTarget({ kind: "resource", id: row.id, label, resourceType: row.resourceType }); }}
                  >
                    <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="text-xs">{menuItems}</ContextMenuContent>
      </ContextMenu>
    );
  };

  const renderFolderRow = (folder: FolderData, depth = 0, children: ResourceRow[]) => {
    const isOpen = expanded.has(folder.id);
    const isRenaming = renamingFolderId === folder.id;

    const folderMenuItems = (
      <>
        <ContextMenuItem onClick={() => { setRenamingFolderId(folder.id); setRenameValue(folder.name); }}>
          <Pencil className="h-3.5 w-3.5 mr-2" /> Rename
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => setDeleteTarget({ kind: "folder", id: folder.id, label: folder.name })}
        >
          <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete folder
        </ContextMenuItem>
      </>
    );

    return (
      <ContextMenu key={folder.id}>
      <div>
        <ContextMenuTrigger asChild>
        <div
          className={cn(
            "group grid items-center h-7 px-2 hover:bg-muted/60 cursor-pointer text-xs rounded-sm transition-colors",
            dragOverFolderId === folder.id && "bg-primary/10 ring-1 ring-primary/30"
          )}
          style={{ gridTemplateColumns: "minmax(0,1fr) 3rem 4.5rem 1.5rem" }}
          onClick={() => toggleFolder(folder.id)}
          onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDragOverFolderId(folder.id); }}
          onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverFolderId(null); }}
          onDrop={e => {
            e.preventDefault();
            if (draggingId) {
              assignItem(draggingId, folder.id);
              if (!expanded.has(folder.id)) toggleFolder(folder.id);
            }
            setDraggingId(null);
            setDragOverFolderId(null);
          }}
        >
          <div className="flex items-center gap-1 min-w-0 overflow-hidden" style={{ paddingLeft: `${depth * 16}px` }}>
            <ChevronRight className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")} />
            {isOpen ? <FolderOpen className="h-3.5 w-3.5 shrink-0 text-amber-500" /> : <FolderClosed className="h-3.5 w-3.5 shrink-0 text-amber-500" />}
            {isRenaming ? (
              <Input
                ref={renameInputRef}
                value={renameValue}
                onChange={e => setRenameValue(e.target.value)}
                onBlur={commitRename}
                onKeyDown={e => { if (e.key === "Enter") commitRename(); if (e.key === "Escape") setRenamingFolderId(null); }}
                onClick={e => e.stopPropagation()}
                className="h-5 text-xs px-1 py-0 ml-1 flex-1 min-w-0 border-border"
              />
            ) : (
              <span className="truncate ml-1 font-medium">{folder.name}</span>
            )}
          </div>
          <span className="text-right text-muted-foreground/60">{children.length > 0 ? `${children.length}` : ""}</span>
          <span className="text-right text-muted-foreground/60">{formatDate(folder.createdAt)}</span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={e => e.stopPropagation()}>
              <button className="flex items-center justify-center opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground rounded transition-opacity">
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="text-xs">
              <DropdownMenuItem onClick={e => { e.stopPropagation(); setRenamingFolderId(folder.id); setRenameValue(folder.name); }}>
                <Pencil className="h-3.5 w-3.5 mr-2" /> Rename
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={e => { e.stopPropagation(); setDeleteTarget({ kind: "folder", id: folder.id, label: folder.name }); }}
              >
                <Trash2 className="h-3.5 w-3.5 mr-2" /> Delete folder
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        </ContextMenuTrigger>
        {isOpen && children.map(row => renderResourceRow(row, depth + 1))}
        <ContextMenuContent className="text-xs">{folderMenuItems}</ContextMenuContent>
      </div>
      </ContextMenu>
    );
  };

  // Build tree: when filtering, show all matching items flat; otherwise show folder structure
  const rows = useMemo(() => {
    if (isFiltering) return filteredResources;
    return filteredResources;
  }, [filteredResources, isFiltering]);

  const folderChildren = useMemo(() => {
    const map: Record<string, ResourceRow[]> = {};
    folders.forEach(f => { map[f.id] = []; });
    filteredResources.forEach(r => {
      const fid = assignments[r.id];
      if (fid && map[fid]) map[fid].push(r);
    });
    return map;
  }, [assignments, filteredResources, folders]);

  const rootItems = useMemo(() =>
    filteredResources.filter(r => !assignments[r.id] || !folders.some(f => f.id === assignments[r.id])),
    [assignments, filteredResources, folders]
  );
  const rootFolders = folders.filter(f => !f.parentId);

  const isEmpty = filteredResources.length === 0 && folders.length === 0;

  return (
    <>
      <div className="sticky top-0 z-10 grid items-center px-2 py-1 bg-background border-b border-border/50" style={{ gridTemplateColumns: "minmax(0,1fr) 3rem 4.5rem 1.5rem" }}>
        <span className="text-[11px] text-muted-foreground/60 font-medium uppercase tracking-wider">Name</span>
        <button
          onClick={() => toggleSort("type")}
          className="text-[11px] font-medium uppercase tracking-wider text-right text-muted-foreground/60 hover:text-foreground transition-colors"
        >
          Type{sortBy === "type" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
        </button>
        <button
          onClick={() => toggleSort("date")}
          className="text-[11px] font-medium uppercase tracking-wider text-right text-muted-foreground/60 hover:text-foreground transition-colors"
        >
          Date{sortBy === "date" ? (sortDir === "asc" ? " ↑" : " ↓") : ""}
        </button>
        <span />
      </div>

      <div className="flex flex-col">
        {isEmpty && (
          <p className="text-xs text-muted-foreground text-center py-8">No resources yet</p>
        )}
        {isFiltering
          ? rows.map(r => renderResourceRow(r, 0))
          : (
            <>
              {rootFolders.map(f => renderFolderRow(f, 0, folderChildren[f.id] || []))}
              {rootItems.map(r => renderResourceRow(r, 0))}
            </>
          )
        }
      </div>

      <AlertDialog open={!!deleteTarget} onOpenChange={open => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{deleteTarget?.kind === "folder" ? "Delete folder?" : "Delete resource?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.kind === "folder"
                ? <>This will delete the folder <strong>{deleteTarget.label}</strong>. Items inside will be moved to the root.</>
                : <>This will remove <strong>{deleteTarget?.label}</strong> from this project.</>
              }
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={confirmDelete}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {bulkLinkedDoc && (
        <BulkLinkSectionsDialog
          open={!!bulkLinkedDoc}
          onOpenChange={(open) => { if (!open) setBulkLinkedDoc(null); }}
          linkedDoc={bulkLinkedDoc}
          onSectionView={onLinkedDocumentView}
        />
      )}
    </>
  );
}
