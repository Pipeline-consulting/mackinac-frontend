import { useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Download, Share2, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjects } from "@/contexts/ProjectsContext";
import { DocumentChat } from "@/components/projects/DocumentChat";
import { DocumentEditor } from "@/components/projects/DocumentEditor";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function DocumentEditorPage() {
  const { projectId, documentId } = useParams<{ projectId: string; documentId: string }>();
  const navigate = useNavigate();
  const { getProject, getDocument, updateDocument, addChatMessage, addDocumentVersion } = useProjects();
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState<string | null>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState("");
  const [isExporting, setIsExporting] = useState(false);

  const project = projectId ? getProject(projectId) : undefined;
  const document = documentId ? getDocument(documentId) : undefined;

  // Export as Markdown
  const handleExportMarkdown = useCallback(() => {
    if (!document) return;
    const content = document.content || "No content yet";
    const blob = new Blob([content], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    
    const a = window.document.createElement("a");
    a.href = url;
    a.download = `${document.title.replace(/[^a-z0-9]/gi, "_")}.md`;
    window.document.body.appendChild(a);
    a.click();
    window.document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    toast.success("Document exported as Markdown");
  }, [document]);

  // Export as PDF
  const handleExportPdf = useCallback(async () => {
    if (!document || !documentId) return;
    
    if (!document.content || !document.content.trim()) {
      toast.error("Cannot export empty document", { 
        description: "Generate some content first before exporting." 
      });
      return;
    }
    
    setIsExporting(true);
    try {
      console.log('📄 Exporting document to PDF...');
      const blob = await api.exportDocumentToPdf(documentId);
      
      const url = URL.createObjectURL(blob);
      const a = window.document.createElement("a");
      a.href = url;
      a.download = `${document.title.replace(/[^a-z0-9]/gi, "_")}.pdf`;
      window.document.body.appendChild(a);
      a.click();
      window.document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      toast.success("Document exported as PDF");
    } catch (err) {
      console.error('PDF export failed:', err);
      toast.error("PDF export failed", {
        description: err instanceof Error ? err.message : "Unknown error"
      });
    } finally {
      setIsExporting(false);
    }
  }, [document, documentId]);

  // Legacy export handler (now shows dropdown)
  const handleExport = handleExportMarkdown;

  const handleShare = useCallback(() => {
    if (!document) return;
    navigator.clipboard.writeText(document.content || "");
    toast.success("Document content copied to clipboard");
  }, [document]);

  if (!project || !document) {
    return (
      <div className="p-6 max-w-7xl mx-auto">
        <div className="flex flex-col items-center justify-center h-96">
          <h2 className="text-xl font-semibold mb-2">Document not found</h2>
          <p className="text-muted-foreground mb-4">
            The document you are looking for does not exist.
          </p>
          <Button onClick={() => navigate(projectId ? `/projects/${projectId}` : "/projects")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Project
          </Button>
        </div>
      </div>
    );
  }

  const hasContent = document.content && document.content.trim().length > 0;

  // Get the content to display - either a version preview or the current document
  const displayContent = previewContent !== null ? previewContent : document.content;

  const handleContentChange = (content: string) => {
    // Clear version preview when user edits
    setActiveVersionId(null);
    setPreviewContent(null);
    updateDocument(document.id, { content, status: "complete" });
  };

  const handleTitleClick = () => {
    setTitleValue(document.title);
    setIsEditingTitle(true);
  };

  const handleTitleSave = () => {
    if (titleValue.trim() && titleValue !== document.title) {
      updateDocument(document.id, { title: titleValue.trim() });
    }
    setIsEditingTitle(false);
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleTitleSave();
    } else if (e.key === "Escape") {
      setIsEditingTitle(false);
    }
  };

  const handleSendMessage = (message: string) => {
    addChatMessage(document.id, "user", message);
  };

  const handleAIResponse = (response: string, newContent?: string) => {
    addChatMessage(document.id, "assistant", response);
    if (newContent) {
      // Save as new version
      addDocumentVersion(document.id, newContent, "AI-generated update");
      updateDocument(document.id, { content: newContent, status: "complete" });
      // Clear any version preview
      setActiveVersionId(null);
      setPreviewContent(null);
    }
  };

  const handleSelectVersion = (versionId: string) => {
    // If clicking the same version, deselect it
    if (activeVersionId === versionId) {
      setActiveVersionId(null);
      setPreviewContent(null);
      return;
    }
    
    // Find the version and preview its content
    const version = document.versions.find(v => v.id === versionId);
    if (version) {
      setActiveVersionId(versionId);
      setPreviewContent(version.content);
    }
  };

  return (
    <div className="h-full min-h-0 flex flex-col overflow-hidden">
      {/* Header */}
      <div
        className={cn(
          "flex items-center gap-3 px-4 py-3",
          hasContent ? "border-b border-border bg-white" : "bg-background"
        )}
      >
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(`/projects/${projectId}`)}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1 min-w-0">
          {isEditingTitle ? (
            <Input
              value={titleValue}
              onChange={(e) => setTitleValue(e.target.value)}
              onBlur={handleTitleSave}
              onKeyDown={handleTitleKeyDown}
              className="text-base font-bold h-auto py-1 max-w-md"
              autoFocus
            />
          ) : (
            <p 
              className="text-base font-bold truncate cursor-pointer hover:text-primary transition-colors"
              onClick={handleTitleClick}
              title="Click to edit title"
            >
              {document.title}
            </p>
          )}
        </div>
        {hasContent && (
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" disabled={isExporting}>
                  {isExporting ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4 mr-2" />
                  )}
                  Export
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={handleExportPdf} disabled={isExporting}>
                  <FileText className="h-4 w-4 mr-2" />
                  Export as PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleExportMarkdown}>
                  <Download className="h-4 w-4 mr-2" />
                  Export as Markdown
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button variant="outline" size="sm" onClick={handleShare}>
              <Share2 className="h-4 w-4 mr-2" />
              Share
            </Button>
          </div>
        )}
      </div>

      {/* Content Area - Chat only or Split View */}
      {hasContent ? (
        <ResizablePanelGroup direction="horizontal" className="flex-1 min-h-0">
          <ResizablePanel defaultSize={35} minSize={25} maxSize={50}>
            <DocumentChat
              document={document}
              onSendMessage={handleSendMessage}
              onAIResponse={handleAIResponse}
              onSelectVersion={handleSelectVersion}
              activeVersionId={activeVersionId}
            />
          </ResizablePanel>
          
          <ResizableHandle withHandle />
          
          <ResizablePanel defaultSize={65} minSize={40}>
            <DocumentEditor
              document={{ ...document, content: displayContent || "" }}
              onContentChange={handleContentChange}
            />
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="flex-1 min-h-0">
          <DocumentChat
            document={document}
            onSendMessage={handleSendMessage}
            onAIResponse={handleAIResponse}
            onSelectVersion={handleSelectVersion}
            activeVersionId={activeVersionId}
          />
        </div>
      )}
    </div>
  );
}
