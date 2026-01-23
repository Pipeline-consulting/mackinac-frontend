import { useState, useCallback, useRef, forwardRef, useImperativeHandle } from "react";
import { Upload, FileText, File, X, FileImage, FileSpreadsheet, Scale, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { LinkedDocument } from "@/contexts/ProjectsContext";

export interface ProjectFile {
  id: string;
  name: string;
  type: string;
  size: number;
  uploadedAt: string;
}

export interface ProjectFilesTabRef {
  triggerFileInput: () => void;
}

interface ProjectFilesTabProps {
  projectId: string;
  files: ProjectFile[];
  linkedDocuments: LinkedDocument[];
  onFilesAdd: (files: File[]) => void;
  onFileRemove: (fileId: string) => void;
  onLinkedDocumentRemove: (id: string) => void;
  onLinkedDocumentView: (docId: string) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

function getFileIcon(type: string) {
  if (type.includes("pdf")) return FileText;
  if (type.includes("image")) return FileImage;
  if (type.includes("spreadsheet") || type.includes("excel") || type.includes("csv")) return FileSpreadsheet;
  return File;
}

export const ProjectFilesTab = forwardRef<ProjectFilesTabRef, ProjectFilesTabProps>(
  function ProjectFilesTab({ projectId, files, linkedDocuments, onFilesAdd, onFileRemove, onLinkedDocumentRemove, onLinkedDocumentView }, ref) {
    const [isDragging, setIsDragging] = useState(false);
    const dragCounter = useRef(0);
    const fileInputRef = useRef<HTMLInputElement>(null);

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

    const hasContent = linkedDocuments.length > 0 || files.length > 0;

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
          <div className="space-y-6">
            {/* Linked Library Documents Section */}
            {linkedDocuments.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Scale className="h-4 w-4" />
                  {linkedDocuments.length} linked document{linkedDocuments.length !== 1 ? "s" : ""}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {linkedDocuments.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:bg-muted/50 transition-colors group"
                    >
                      <div className={cn(
                        "w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0",
                        doc.sourceType === 'mcl' ? "bg-primary/10" : "bg-secondary"
                      )}>
                        {doc.sourceType === 'mcl' ? (
                          <Scale className="h-5 w-5 text-primary" />
                        ) : (
                          <FileText className="h-5 w-5 text-secondary-foreground" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={cn(
                            "text-xs font-medium px-1.5 py-0.5 rounded",
                            doc.sourceType === 'mcl' 
                              ? "bg-primary/10 text-primary" 
                              : "bg-secondary text-secondary-foreground"
                          )}>
                            {doc.sourceType === 'mcl' ? 'Law' : 'Code'}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {doc.sourceType === 'mcl' ? doc.sectionNumber : doc.ruleStart}
                          </span>
                        </div>
                        <p className="text-sm font-medium truncate mt-0.5">{doc.title}</p>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => onLinkedDocumentView(doc.docId)}
                          title="View document"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          onClick={() => onLinkedDocumentRemove(doc.id)}
                          title="Remove link"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Uploaded Files Section */}
            {files.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <Upload className="h-4 w-4" />
                  {files.length} uploaded file{files.length !== 1 ? "s" : ""}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {files.map((file) => {
                    const FileIcon = getFileIcon(file.type);
                    return (
                      <div
                        key={file.id}
                        className="flex items-center gap-3 p-3 rounded-lg border border-border bg-card hover:bg-muted/50 transition-colors group"
                      >
                        <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                          <FileIcon className="h-5 w-5 text-muted-foreground" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{file.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatFileSize(file.size)} • {formatDistanceToNow(new Date(file.uploadedAt), { addSuffix: true })}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => onFileRemove(file.id)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Upload className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium text-foreground mb-1">
              No files or documents
            </h3>
            <p className="text-muted-foreground text-sm max-w-sm mb-4">
              Search the library to link MCL or MAC documents, or drag and drop files to upload.
            </p>
          </div>
        )}
      </div>
    );
  }
);
