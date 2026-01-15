import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjects } from "@/contexts/ProjectsContext";
import { DocumentChat } from "@/components/projects/DocumentChat";
import { DocumentEditor } from "@/components/projects/DocumentEditor";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";

export default function DocumentEditorPage() {
  const { projectId, documentId } = useParams<{ projectId: string; documentId: string }>();
  const navigate = useNavigate();
  const { getProject, getDocument, updateDocument, addChatMessage, addDocumentVersion } = useProjects();
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [previewContent, setPreviewContent] = useState<string | null>(null);

  const project = projectId ? getProject(projectId) : undefined;
  const document = documentId ? getDocument(documentId) : undefined;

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

  const handleTitleChange = (title: string) => {
    updateDocument(document.id, { title });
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
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-border bg-background">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(`/projects/${projectId}`)}
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1 min-w-0">
          <p className="text-sm text-muted-foreground truncate">{project.title}</p>
        </div>
      </div>

      {/* Content Area - Chat only or Split View */}
      {hasContent ? (
        <ResizablePanelGroup direction="horizontal" className="flex-1">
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
              onTitleChange={handleTitleChange}
            />
          </ResizablePanel>
        </ResizablePanelGroup>
      ) : (
        <div className="flex-1">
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
