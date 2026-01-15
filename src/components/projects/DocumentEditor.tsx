import { useState, useCallback } from "react";
import { Download, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { ProjectDocument } from "@/contexts/ProjectsContext";
import { TipTapEditor } from "./TipTapEditor";
import { toast } from "sonner";

interface DocumentEditorProps {
  document: ProjectDocument;
  onContentChange: (content: string) => void;
  onTitleChange: (title: string) => void;
}

export function DocumentEditor({ document, onContentChange, onTitleChange }: DocumentEditorProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState(document.title);

  const handleTitleBlur = () => {
    setIsEditingTitle(false);
    if (titleValue.trim() && titleValue !== document.title) {
      onTitleChange(titleValue.trim());
    } else {
      setTitleValue(document.title);
    }
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleTitleBlur();
    } else if (e.key === "Escape") {
      setTitleValue(document.title);
      setIsEditingTitle(false);
    }
  };

  const handleExport = useCallback(() => {
    // Create a blob with the document content
    const content = document.content || "No content yet";
    const blob = new Blob([content], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    
    // Create download link
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `${document.title.replace(/[^a-z0-9]/gi, "_")}.md`;
    window.document.body.appendChild(a);
    a.click();
    window.document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    toast.success("Document exported successfully");
  }, [document.content, document.title]);

  const handleShare = useCallback(() => {
    // Copy content to clipboard
    navigator.clipboard.writeText(document.content || "");
    toast.success("Document content copied to clipboard");
  }, [document.content]);

  // Calculate word count from content
  const wordCount = document.content
    ? document.content.trim().split(/\s+/).filter(Boolean).length
    : 0;

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-3 border-b border-border">
        <div className="flex-1 min-w-0 mr-4">
          {isEditingTitle ? (
            <Input
              value={titleValue}
              onChange={(e) => setTitleValue(e.target.value)}
              onBlur={handleTitleBlur}
              onKeyDown={handleTitleKeyDown}
              className="text-lg font-semibold h-auto py-1"
              autoFocus
            />
          ) : (
            <h1
              className="text-lg font-semibold truncate cursor-pointer hover:text-primary transition-colors"
              onClick={() => setIsEditingTitle(true)}
              title="Click to edit title"
            >
              {document.title}
            </h1>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="h-4 w-4 mr-2" />
            Export
          </Button>
          <Button variant="outline" size="sm" onClick={handleShare}>
            <Share2 className="h-4 w-4 mr-2" />
            Share
          </Button>
        </div>
      </div>

      {/* Document Info */}
      <div className="flex items-center gap-3 px-6 py-2 border-b border-border bg-muted/30">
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

      {/* TipTap Editor */}
      <div className="flex-1 overflow-hidden">
        <TipTapEditor
          content={document.content || ""}
          onChange={onContentChange}
          placeholder="Start writing your document..."
        />
      </div>
    </div>
  );
}
