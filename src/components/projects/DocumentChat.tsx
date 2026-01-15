import { useState, useRef, useEffect } from "react";
import { Send, Sparkles, History, ChevronDown, ChevronUp, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ProjectDocument } from "@/contexts/ProjectsContext";
import { VersionCard } from "./VersionCard";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

interface DocumentChatProps {
  document: ProjectDocument;
  onSendMessage: (message: string) => void;
  onAIResponse: (response: string, newContent?: string) => void;
}

export function DocumentChat({ document, onSendMessage, onAIResponse }: DocumentChatProps) {
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [outlineGenerated, setOutlineGenerated] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector("[data-radix-scroll-area-viewport]");
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [document.chatMessages]);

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const showGenerateButton = outlineGenerated && !document.content && !isLoading;

  return (
    <div className="h-full flex flex-col bg-muted/30">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-background">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="font-medium text-sm">AI Assistance</span>
        </div>
      </div>

      {/* Messages - flex-col-reverse to align content at bottom */}
      <ScrollArea className="flex-1 px-4" ref={scrollAreaRef}>
        <div className="min-h-full flex flex-col justify-end py-4 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "rounded-lg p-3",
                msg.role === "user"
                  ? "bg-muted ml-4"
                  : "bg-background border border-border mr-4"
              )}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-medium">
                  {msg.role === "user" ? "You" : "AI Assistant"}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(msg.timestamp), { addSuffix: true })}
                </span>
              </div>
              <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
            </div>
          ))}

          {isLoading && (
            <div className="bg-background border border-border rounded-lg p-3 mr-4">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-medium">AI Assistant</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
                <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Generate Document Button */}
      {showGenerateButton && (
        <div className="px-4 py-3 border-t border-border bg-background">
          <Button 
            onClick={handleGenerateDocument}
            className="w-full"
            size="lg"
          >
            <FileText className="h-4 w-4 mr-2" />
            Generate Document
          </Button>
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
                <VersionCard key={version.id} version={version} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input */}
      <div className="p-4 bg-background">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask AI to refine your draft..."
            className="min-h-[44px] max-h-32 resize-none"
            rows={1}
            disabled={isLoading}
          />
          <Button 
            type="submit" 
            size="icon"
            disabled={!input.trim() || isLoading}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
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
