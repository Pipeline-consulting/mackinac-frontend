import { useState, useCallback, useRef, forwardRef, useImperativeHandle } from "react";
import { Upload, FileText, File, X, FileImage, FileSpreadsheet, Scale, Link2, ExternalLink, Archive, Loader2, Sparkles, Camera, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { ProjectFile, LinkedDocument, ProjectLink, ScreenshotFile, useProjects } from "@/contexts/ProjectsContext";
import { useNavigate } from "react-router-dom";
import { BulkLinkSectionsDialog } from "@/components/projects/BulkLinkSectionsDialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from "@/components/ui/dialog";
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
import { ScrollArea } from "@/components/ui/scroll-area";

export interface ProjectFilesTabRef {
  triggerFileInput: () => void;
}

interface ProjectFilesTabProps {
  projectId: string;
  files: ProjectFile[];
  screenshots?: ScreenshotFile[];
  linkedDocuments: LinkedDocument[];
  projectLinks: ProjectLink[];
  searchQuery?: string;
  onFilesAdd: (files: File[]) => void;
  onFileRemove: (fileId: string) => void;
  onLinkedDocumentRemove: (id: string) => void;
  onLinkedDocumentView: (docId: string) => void;
  onProjectLinkRemove: (id: string) => void;
  onArchiveView?: (archiveId: string) => void;
}

function truncateUrl(url: string, maxLength: number = 50): string {
  try {
    const parsed = new URL(url);
    const domain = parsed.hostname.replace('www.', '');
    const path = parsed.pathname;
    const display = domain + path;
    if (display.length <= maxLength) return display;
    return display.substring(0, maxLength - 3) + '...';
  } catch {
    if (url.length <= maxLength) return url;
    return url.substring(0, maxLength - 3) + '...';
  }
}

type FileItem =
  | { type: 'library'; data: LinkedDocument }
  | { type: 'link'; data: ProjectLink }
  | { type: 'file'; data: ProjectFile }
  | { type: 'screenshot'; data: ScreenshotFile };

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function getFileIcon(type: string) {
  const t = type.toLowerCase();
  if (t.includes("pdf")) return FileText;
  if (t.includes("image")) return FileImage;
  if (t.includes("spreadsheet") || t.includes("excel") || t.includes("xls") || t.includes("csv")) return FileSpreadsheet;
  if (t.includes("word") || t.includes("document") || t.includes("docx")) return FileText;
  return File;
}

function getFileTypeLabel(type: string): string {
  const t = type.toLowerCase();
  if (t.includes("pdf")) return "PDF";
  if (t.includes("spreadsheet") || t.includes("excel") || t.includes("xls")) return "XLS";
  if (t.includes("csv")) return "CSV";
  if (t.includes("word") || t.includes("docx") || (t.includes("document") && !t.includes("spreadsheet"))) return "DOC";
  if (t.includes("text") || t.includes("plain")) return "TXT";
  if (t.includes("markdown") || t.includes("md")) return "MD";
  if (t.includes("image")) return "IMG";
  return "FILE";
}

export const ProjectFilesTab = forwardRef<ProjectFilesTabRef, ProjectFilesTabProps>(
  function ProjectFilesTab({
    projectId,
    files,
    screenshots = [],
    linkedDocuments,
    projectLinks,
    searchQuery = "",
    onFilesAdd,
    onFileRemove,
    onLinkedDocumentRemove,
    onLinkedDocumentView,
    onProjectLinkRemove,
    onArchiveView
  }, ref) {
    const [isDragging, setIsDragging] = useState(false);
    const [viewingAiFile, setViewingAiFile] = useState<ProjectFile | null>(null);
    const [viewingScreenshot, setViewingScreenshot] = useState<ScreenshotFile | null>(null);
    const [bulkLinkedDoc, setBulkLinkedDoc] = useState<LinkedDocument | null>(null);
    const [confirmDelete, setConfirmDelete] = useState<{
      type: 'file' | 'link' | 'library';
      id: string;
      name: string;
    } | null>(null);
    const dragCounter = useRef(0);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const navigate = useNavigate();
    const { downloadProjectFile } = useProjects();

    useImperativeHandle(ref, () => ({
      triggerFileInput: () => {
        fileInputRef.current?.click();
      },
    }));

    const handleDragEnter = useCallback((e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounter.current++;
      if (e.dataTransfer.types.includes("Files")) {
        setIsDragging(true);
      }
    }, []);

    const handleDragLeave = useCallback((e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounter.current--;
      if (dragCounter.current === 0) {
        setIsDragging(false);
      }
    }, []);

    const handleDragOver = useCallback((e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
    }, []);

    const handleDrop = useCallback((e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      dragCounter.current = 0;
      setIsDragging(false);

      const droppedFiles = Array.from(e.dataTransfer.files);
      if (droppedFiles.length > 0) {
        onFilesAdd(droppedFiles);
      }
    }, [onFilesAdd]);

    const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFiles = e.target.files ? Array.from(e.target.files) : [];
      if (selectedFiles.length > 0) {
        onFilesAdd(selectedFiles);
      }
      e.target.value = "";
    }, [onFilesAdd]);

    // Filter items based on search query
    const searchLower = searchQuery.toLowerCase();
    const filteredLinkedDocs = linkedDocuments.filter(d =>
      d.title.toLowerCase().includes(searchLower) ||
      d.description?.toLowerCase().includes(searchLower)
    );
    const filteredLinks = projectLinks.filter(l =>
      l.title.toLowerCase().includes(searchLower) ||
      l.url.toLowerCase().includes(searchLower)
    );
    const filteredFiles = files.filter(f =>
      f.name.toLowerCase().includes(searchLower)
    );
    const filteredScreenshots = screenshots.filter(s =>
      s.name.toLowerCase().includes(searchLower) ||
      (s.sourceUrl || '').toLowerCase().includes(searchLower)
    );

    // Combine all items into a unified list sorted by date
    const allItems: FileItem[] = [
      ...filteredLinkedDocs.map(d => ({ type: 'library' as const, data: d })),
      ...filteredLinks.map(l => ({ type: 'link' as const, data: l })),
      ...filteredFiles.map(f => ({ type: 'file' as const, data: f })),
      ...filteredScreenshots.map(s => ({ type: 'screenshot' as const, data: s })),
    ].sort((a, b) => {
      const dateA = a.type === 'library' ? a.data.linkedAt
        : a.type === 'link' ? a.data.addedAt
          : a.data.createdAt;
      const dateB = b.type === 'library' ? b.data.linkedAt
        : b.type === 'link' ? b.data.addedAt
          : b.data.createdAt;
      return new Date(dateB).getTime() - new Date(dateA).getTime();
    });

    const hasContent = allItems.length > 0;

    return (
      <div
        className="relative min-h-[400px]"
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx"
          onChange={handleFileInput}
          className="sr-only"
        />

        {/* Full-page drop overlay */}
        {isDragging && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/95 border-2 border-dashed border-primary rounded-lg">
            <div className="flex flex-col items-center text-center">
              <Upload className="h-16 w-16 text-primary mb-4" />
              <h3 className="text-xl font-semibold text-foreground mb-1">
                Drop files here
              </h3>
              <p className="text-muted-foreground">
                Release to upload your files
              </p>
            </div>
          </div>
        )}

        {hasContent ? (
          <div className="rounded-lg border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-white">
                  <TableHead className="w-[100px]">Type</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead className="w-[120px]">Added</TableHead>
                  <TableHead className="w-[100px] text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allItems.map((item) => {
                  if (item.type === 'library') {
                    const doc = item.data;
                    const isBulkScope = doc.linkScope === 'chapter' || doc.linkScope === 'act';
                    const typeBadgeLabel = doc.linkScope === 'chapter'
                      ? 'Chapter'
                      : doc.linkScope === 'act'
                        ? 'Public Act'
                        : doc.sourceType === 'mcl'
                          ? 'Law'
                          : 'Code';
                    return (
                      <TableRow
                        key={doc.id}
                        className="cursor-pointer bg-white hover:bg-muted/50"
                        onClick={() => {
                          if (isBulkScope || !doc.docId) {
                            setBulkLinkedDoc(doc);
                            return;
                          }
                          onLinkedDocumentView(doc.docId);
                        }}
                      >
                        <TableCell>
                          <Badge
                            variant="secondary"
                            className={cn(
                              "font-medium",
                              doc.sourceType === 'mcl'
                                ? "bg-primary/10 text-primary hover:bg-primary/20"
                                : "bg-secondary text-secondary-foreground"
                            )}
                          >
                            {typeBadgeLabel}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {isBulkScope ? (
                              <BookOpen className="h-4 w-4 text-primary shrink-0" />
                            ) : doc.sourceType === 'mcl' ? (
                              <Scale className="h-4 w-4 text-primary shrink-0" />
                            ) : (
                              <FileText className="h-4 w-4 text-secondary-foreground shrink-0" />
                            )}
                            <div className="min-w-0">
                              <p className="font-medium truncate">{doc.title}</p>
                              {doc.description && (
                                <p className="text-xs text-muted-foreground truncate">{doc.description}</p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {formatDistanceToNow(new Date(doc.linkedAt), { addSuffix: true })}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDelete({ type: 'library', id: doc.id, name: doc.title });
                              }}
                              title="Remove"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  }

                  if (item.type === 'link') {
                    const link = item.data;
                    const hasArchive = !!link.archiveId;
                    const isPending = link.archiveStatus === 'pending';
                    const isFailed = link.archiveStatus === 'failed';

                    const handleRowClick = () => {
                      // Don't allow clicking while processing
                      if (isPending) return;

                      if (hasArchive && onArchiveView) {
                        onArchiveView(link.archiveId!);
                      } else {
                        window.open(link.url, '_blank');
                      }
                    };

                    return (
                      <TableRow
                        key={link.id}
                        className={cn(
                          "bg-white hover:bg-muted/50",
                          isPending ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                        )}
                        onClick={handleRowClick}
                      >
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="font-medium">
                              Link
                            </Badge>
                            {isPending && (
                              <Badge variant="secondary" className="font-medium text-xs bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
                                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                Processing
                              </Badge>
                            )}
                            {hasArchive && !isPending && (
                              <Badge variant="secondary" className="font-medium text-xs bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">
                                <Archive className="h-3 w-3 mr-1" />
                                Archived
                              </Badge>
                            )}
                            {isFailed && !hasArchive && (
                              <Badge variant="secondary" className="font-medium text-xs bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
                                Failed
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Link2 className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div className="min-w-0">
                              <p className="font-medium truncate">{link.title}</p>
                              <p className="text-xs text-muted-foreground truncate">{truncateUrl(link.url)}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {formatDistanceToNow(new Date(link.addedAt), { addSuffix: true })}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={(e) => {
                                e.stopPropagation();
                                window.open(link.url, '_blank');
                              }}
                              title="Open original link"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDelete({ type: 'link', id: link.id, name: link.title });
                              }}
                              title="Remove"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  }

                  if (item.type === 'screenshot') {
                    const shot = item.data;
                    return (
                      <TableRow
                        key={shot.id}
                        className="bg-white hover:bg-muted/50 cursor-pointer"
                        onClick={() => setViewingScreenshot(shot)}
                      >
                        <TableCell>
                          <Badge variant="outline" className="font-medium flex items-center gap-1 w-fit">
                            <Camera className="h-3 w-3" />
                            Screenshot
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2 min-w-0">
                            <img
                              src={shot.publicUrl}
                              alt={shot.name}
                              className="h-8 w-12 object-cover rounded shrink-0 border border-border"
                            />
                            <div className="min-w-0">
                              <p className="font-medium truncate">{shot.name}</p>
                              {shot.sourceUrl && (
                                <p className="text-xs text-muted-foreground truncate">{truncateUrl(shot.sourceUrl)}</p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {formatDistanceToNow(new Date(shot.createdAt), { addSuffix: true })}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={(e) => {
                              e.stopPropagation();
                              window.open(shot.publicUrl, '_blank');
                            }}
                            title="Open in new tab"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  }

                  // Uploaded file type
                  const file = item.data as ProjectFile;
                  const FileIcon = getFileIcon(file.type);
                  return (
                    <TableRow key={file.id} className="bg-white hover:bg-muted/50">
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <Badge variant="secondary" className="font-medium w-fit">
                            {getFileTypeLabel(file.type)}
                          </Badge>
                          {file.aiStatus === 'processing' && (
                            <Badge
                              variant="secondary"
                              className="font-medium text-xs bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 w-fit flex items-center gap-1"
                            >
                              <Loader2 className="h-3 w-3 animate-spin" />
                              Processing AI
                            </Badge>
                          )}
                          {file.aiStatus === 'failed' && (
                            <Badge
                              variant="secondary"
                              className="font-medium text-xs bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 w-fit"
                            >
                              AI Failed
                            </Badge>
                          )}
                          {file.aiText && (
                            <Badge
                              variant="outline"
                              className="font-medium bg-primary/5 text-primary border-primary/20 cursor-pointer hover:bg-primary/10 transition-colors w-fit flex items-center gap-1"
                              onClick={() => setViewingAiFile(file)}
                            >
                              <Sparkles className="h-3 w-3" />
                              AI Text
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div
                          className="flex items-center gap-2 cursor-pointer group"
                          onClick={() => downloadProjectFile(file.id)}
                          title={`Download ${file.name}`}
                        >
                          <FileIcon className="h-4 w-4 text-muted-foreground shrink-0 group-hover:text-primary transition-colors" />
                          <div className="min-w-0">
                            <p className="font-medium truncate group-hover:text-primary transition-colors">{file.name}</p>
                            <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {formatDistanceToNow(new Date(file.createdAt), { addSuffix: true })}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDelete({ type: 'file', id: file.id, name: file.name });
                          }}
                          title="Remove"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center border-2 border-dashed border-border rounded-lg">
            <Upload className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-1">
              No files yet
            </h3>
            <p className="text-muted-foreground text-sm max-w-sm">
              Click "Add File" to link documents from the library, add URLs, or upload files from your computer.
            </p>
          </div>
        )}

        {/* AI Text Viewer Dialog */}
        <Dialog open={!!viewingAiFile} onOpenChange={() => setViewingAiFile(null)}>
          <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                AI Generated Extract
              </DialogTitle>
              <DialogDescription>
                Cleaned text extract for {viewingAiFile?.name}
              </DialogDescription>
            </DialogHeader>
            <ScrollArea className="flex-1 mt-4 rounded-md border p-4 bg-muted/30 max-h-[500px] overflow-y-auto">
              <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                {viewingAiFile?.aiText || "No text generated yet."}
              </div>
            </ScrollArea>
            <div className="flex justify-end mt-4">
              <Button onClick={() => setViewingAiFile(null)}>Close</Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Screenshot Viewer Dialog */}
        <Dialog open={!!viewingScreenshot} onOpenChange={() => setViewingScreenshot(null)}>
          <DialogContent className="max-w-4xl p-0 overflow-hidden">
            <DialogHeader className="px-4 pt-4 pb-2">
              <DialogTitle className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-primary" />
                {viewingScreenshot?.name}
              </DialogTitle>
              {viewingScreenshot?.sourceUrl && (
                <DialogDescription>
                  <a
                    href={viewingScreenshot.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary hover:underline inline-flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {truncateUrl(viewingScreenshot.sourceUrl, 80)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </DialogDescription>
              )}
            </DialogHeader>
            <div className="px-4 pb-4">
              <img
                src={viewingScreenshot?.publicUrl}
                alt={viewingScreenshot?.name}
                className="w-full rounded-md border border-border object-contain max-h-[70vh]"
              />
            </div>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Alert */}
        <AlertDialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This will remove <strong>{confirmDelete?.name}</strong> from this project.
                {confirmDelete?.type === 'file' && " This action cannot be undone and will permanently delete the file from storage."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (!confirmDelete) return;
                  if (confirmDelete.type === 'file') onFileRemove(confirmDelete.id);
                  if (confirmDelete.type === 'link') onProjectLinkRemove(confirmDelete.id);
                  if (confirmDelete.type === 'library') onLinkedDocumentRemove(confirmDelete.id);
                  setConfirmDelete(null);
                }}
              >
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
      </div>
    );
  }
);
