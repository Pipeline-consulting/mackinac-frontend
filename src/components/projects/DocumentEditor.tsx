import { Separator } from "@/components/ui/separator";
import { ProjectDocument } from "@/contexts/ProjectsContext";
import { TipTapEditor } from "./TipTapEditor";

interface DocumentEditorProps {
  document: ProjectDocument;
  onContentChange: (content: string) => void;
  onTitleChange?: (title: string) => void;
  isSaving?: boolean;
  onClose?: () => void;
}

export function DocumentEditor({ document, onContentChange, onTitleChange, isSaving, onClose }: DocumentEditorProps) {
  // Calculate word count from content
  const wordCount = document.content
    ? document.content.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="h-full flex flex-col bg-card">
      {/* TipTap Editor */}
      <div className="flex-1 overflow-hidden">
        <TipTapEditor
          content={document.content || ""}
          onChange={onContentChange}
          placeholder="Start writing your document..."
          title={onTitleChange !== undefined ? document.title : undefined}
          onTitleChange={onTitleChange}
          isSaving={isSaving}
          onClose={onClose}
        />
      </div>

      {/* Document Info - at bottom */}
      <div className="flex items-center gap-3 px-6 py-2 bg-card">
        <span className="text-sm text-muted-foreground">
          {wordCount.toLocaleString()} words
        </span>
        {document.versions.length > 0 && (
          <>
            <Separator orientation="vertical" className="h-4" />
            <span className="text-sm text-muted-foreground">
              Version {document.versions.length + 1}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
