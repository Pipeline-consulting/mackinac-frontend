import { useState, useRef, useEffect } from "react";
import { Sparkles, History, ChevronDown, ChevronUp, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProjectDocument } from "@/contexts/ProjectsContext";
import { VersionCard } from "./VersionCard";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { ChatInputArea } from "@/components/chat/ChatInputArea";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";

interface DocumentChatProps {
  document: ProjectDocument;
  onSendMessage: (message: string) => void;
  onAIResponse: (response: string, newContent?: string) => void;
  onSelectVersion?: (versionId: string) => void;
  activeVersionId?: string | null;
}

export function DocumentChat({ document, onSendMessage, onAIResponse, onSelectVersion, activeVersionId }: DocumentChatProps) {
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [outlineGenerated, setOutlineGenerated] = useState(false);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [document.chatMessages, isLoading]);

  // Check if outline exists in chat history (for page refreshes)
  useEffect(() => {
    const hasOutlineInHistory = document.chatMessages.some(
      (msg) => msg.role === "assistant" && msg.content.includes("proposed outline")
    );
    if (hasOutlineInHistory && !document.content) {
      setOutlineGenerated(true);
    }
  }, [document.chatMessages, document.content]);

  // Show initial AI message if no messages exist
  const messages = document.chatMessages.length > 0 
    ? document.chatMessages 
    : [{
        id: "initial",
        role: "assistant" as const,
        content: document.content 
          ? "I've loaded your document. How can I help you refine it? You can ask me to expand sections, change the tone, add citations, or restructure the content."
          : "Let's create your document! Tell me what you'd like to write about, and I'll help you draft an outline first. What's the main topic or goal of this document?",
        timestamp: document.createdAt,
      }];

  const handleSubmit = () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput("");
    onSendMessage(userMessage);
    setIsLoading(true);

    // Simulate AI response (replace with actual API call later)
    setTimeout(() => {
      const isFirstMessage = document.chatMessages.length === 0;
      
      if (isFirstMessage && !document.content) {
        // Generate initial outline
        const outline = generateMockOutline(userMessage, document.title);
        setOutlineGenerated(true);
        onAIResponse(
          `Great! Based on your request, here's a proposed outline for your document:\n\n${outline}\n\nWould you like any changes to the structure before I generate the full document?`,
        );
      } else {
        // Refinement request
        const refinedContent = document.content 
          ? `${document.content}\n\n[Updated based on your request: "${userMessage}"]`
          : generateMockDocument(document.title);
        onAIResponse(
          "I've updated the document based on your feedback. The changes have been applied to the editor. Is there anything else you'd like me to adjust?",
          refinedContent
        );
      }
      setIsLoading(false);
    }, 1500);
  };

  const handleGenerateDocument = () => {
    setIsLoading(true);
    
    setTimeout(() => {
      const content = generateMockDocument(document.title);
      onAIResponse(
        "I've generated your document! You can see it in the editor on the right. Feel free to edit it directly or ask me to make specific changes.",
        content
      );
      setOutlineGenerated(false);
      setIsLoading(false);
    }, 1500);
  };

  const showGenerateButton = outlineGenerated && !document.content && !isLoading;

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-background">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="font-medium text-sm">AI Assistance</span>
        </div>
      </div>

      {/* Messages - scrollable area with messages flowing top to bottom */}
      <div 
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto"
      >
        <div className="max-w-3xl mx-auto p-4 space-y-4">
          {messages.map((msg) => (
            <ChatMessageBubble
              key={msg.id}
              role={msg.role}
              content={msg.content}
              avatarUrl={msg.role === "user" ? profile?.avatar_url || undefined : undefined}
              userName={msg.role === "user" ? profile?.name || undefined : undefined}
              isStreaming={false}
            />
          ))}

          {isLoading && (
            <ChatMessageBubble
              role="assistant"
              content=""
              isStreaming={true}
            />
          )}
          
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Generate Document Button */}
      {showGenerateButton && (
        <div className="px-4 py-3 bg-background">
          <div className="max-w-3xl mx-auto">
            <Button 
              onClick={handleGenerateDocument}
              className="w-full"
              size="lg"
            >
              <FileText className="h-4 w-4 mr-2" />
              Generate Document
            </Button>
          </div>
        </div>
      )}

      {/* Version History */}
      {document.versions.length > 0 && (
        <div className="border-t border-border">
          <button
            onClick={() => setShowVersions(!showVersions)}
            className="w-full flex items-center justify-between px-4 py-2 hover:bg-muted/50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">Version History</span>
              <span className="text-xs text-muted-foreground">
                ({document.versions.length} version{document.versions.length !== 1 ? "s" : ""})
              </span>
            </div>
            {showVersions ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          
          {showVersions && (
            <div className="px-4 pb-3 space-y-2 max-h-48 overflow-y-auto">
              {document.versions.map((version) => (
                <VersionCard 
                  key={version.id} 
                  version={version}
                  isActive={activeVersionId === version.id}
                  onClick={() => onSelectVersion?.(version.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input - pinned at bottom */}
      <ChatInputArea
        value={input}
        onChange={setInput}
        onSubmit={handleSubmit}
        placeholder="Ask AI to refine your draft..."
        isLoading={isLoading}
      />
    </div>
  );
}

// Mock functions for generating content (replace with actual AI integration)
function generateMockOutline(topic: string, title: string): string {
  return `**${title}**

1. **Executive Summary**
   - Key findings and recommendations

2. **Introduction**
   - Background and context
   - Purpose of this document

3. **Analysis**
   - Current state assessment
   - Key challenges identified
   - Stakeholder perspectives

4. **Recommendations**
   - Primary recommendation
   - Supporting actions
   - Implementation timeline

5. **Conclusion**
   - Summary of key points
   - Call to action`;
}

function generateMockDocument(title: string): string {
  return `# ${title}

## Executive Summary

This document presents a comprehensive analysis of the subject matter, outlining key findings and actionable recommendations for stakeholders.

## Introduction

The purpose of this document is to provide a thorough examination of the topic at hand. This analysis draws from multiple sources and perspectives to offer a balanced and well-researched perspective.

### Background

Understanding the historical context is essential for grasping the current landscape and future implications of this subject.

## Key Findings

1. **Finding One**: Initial analysis reveals significant patterns that warrant further investigation.

2. **Finding Two**: Stakeholder feedback indicates strong interest in pursuing alternative approaches.

3. **Finding Three**: Comparative analysis with similar cases provides valuable insights for decision-making.

## Recommendations

Based on the analysis presented above, we recommend the following course of action:

- **Primary Recommendation**: Implement a phased approach to address the identified challenges.
- **Supporting Action 1**: Establish a working group to oversee implementation.
- **Supporting Action 2**: Develop metrics to measure progress and outcomes.

## Conclusion

This document has outlined the key considerations and provided actionable recommendations. We encourage stakeholders to review these findings and engage in continued dialogue to ensure successful outcomes.

---

*Document generated with AI assistance. Please review and edit as needed.*`;
}
