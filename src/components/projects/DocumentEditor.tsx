import { useState, useCallback } from "react";
import { Download, Share2, Bold, Italic, Underline, Heading1, List, ListOrdered, Quote, Link } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Toggle } from "@/components/ui/toggle";
import { ProjectDocument } from "@/contexts/ProjectsContext";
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
    a.download = `${document.title.replace(/[^a-z0-9]/gi, "_")}.txt`;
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
        <Badge variant="secondary">{document.documentType}</Badge>
        <Separator orientation="vertical" className="h-4" />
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

      {/* Toolbar */}
      <div className="flex items-center gap-1 px-6 py-2 border-b border-border">
        <Toggle size="sm" aria-label="Bold">
          <Bold className="h-4 w-4" />
        </Toggle>
        <Toggle size="sm" aria-label="Italic">
          <Italic className="h-4 w-4" />
        </Toggle>
        <Toggle size="sm" aria-label="Underline">
          <Underline className="h-4 w-4" />
        </Toggle>
        <Separator orientation="vertical" className="h-6 mx-1" />
        <Toggle size="sm" aria-label="Heading">
          <Heading1 className="h-4 w-4" />
        </Toggle>
        <Toggle size="sm" aria-label="Bullet List">
          <List className="h-4 w-4" />
        </Toggle>
        <Toggle size="sm" aria-label="Numbered List">
          <ListOrdered className="h-4 w-4" />
        </Toggle>
        <Separator orientation="vertical" className="h-6 mx-1" />
        <Toggle size="sm" aria-label="Quote">
          <Quote className="h-4 w-4" />
        </Toggle>
        <Toggle size="sm" aria-label="Link">
          <Link className="h-4 w-4" />
        </Toggle>
      </div>

      {/* Editor Content */}
      <ScrollArea className="flex-1">
        <div className="p-6">
          {document.content ? (
            <Textarea
              value={document.content}
              onChange={(e) => onContentChange(e.target.value)}
              className="min-h-[500px] resize-none border-0 shadow-none focus-visible:ring-0 p-0 text-base leading-relaxed"
              placeholder="Start writing your document..."
            />
          ) : (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mb-4">
                <Quote className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-medium mb-2">No content yet</h3>
              <p className="text-muted-foreground max-w-md">
                Start a conversation with the AI assistant on the left to generate your document, 
                or begin typing directly here.
              </p>
              <Textarea
                value={document.content}
                onChange={(e) => onContentChange(e.target.value)}
                className="mt-6 min-h-[200px] max-w-2xl resize-none"
                placeholder="Start writing your document..."
              />
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
