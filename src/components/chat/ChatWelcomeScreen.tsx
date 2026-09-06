import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useRef, useEffect } from "react";
import { StandardChatInput, StandardChatInputRef } from "./StandardChatInput";

interface PromptTemplate {
  id: string;
  name: string;
  is_active?: boolean;
}

interface ChatWelcomeScreenProps {
  userName: string;
  input: string;
  onInputChange: (value: string) => void;
  onSend: () => void;
  onSuggestionClick: (suggestion: string) => void;
  onKeyPress: (e: React.KeyboardEvent) => void;
  onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  selectedFiles: File[];
  onRemoveFile: (index: number) => void;
  isLoading: boolean;
  isLoadingTemplates: boolean;
  uploadingFiles: boolean;
  templates?: PromptTemplate[];
  selectedTemplateId?: string;
  onTemplateChange?: (templateId: string) => void;
  webSearchEnabled?: boolean;
  onWebSearchToggle?: () => void;
  reasoningEnabled?: boolean;
  onReasoningToggle?: () => void;
  agenticEnabled?: boolean;
  onAgenticToggle?: () => void;
}

const SUGGESTIONS = [
  "Summarize MCL 750.224f",
  "Compare regulation changes over time",
  "Find administrative rules on licensing",
  "Explain the history of education funding",
];

const getTimeBasedGreeting = (name: string): string => {
  const hour = new Date().getHours();
  let timeGreeting: string;
  if (hour < 12) timeGreeting = "Good morning";
  else if (hour < 17) timeGreeting = "Good afternoon";
  else timeGreeting = "Good evening";
  const firstName = name?.split(" ")[0] || "there";
  return `${timeGreeting}, ${firstName}`;
};

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
};

export function ChatWelcomeScreen({
  userName,
  input,
  onInputChange,
  onSend,
  onSuggestionClick,
  onFileSelect,
  selectedFiles,
  onRemoveFile,
  isLoading,
  isLoadingTemplates,
  uploadingFiles,
  templates = [],
  selectedTemplateId,
  onTemplateChange,
  webSearchEnabled = true,
  onWebSearchToggle,
  reasoningEnabled = false,
  onReasoningToggle,
  agenticEnabled = false,
  onAgenticToggle,
}: ChatWelcomeScreenProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<StandardChatInputRef>(null);

  useEffect(() => {
    if (!uploadingFiles) {
      inputRef.current?.focus();
    }
  }, [uploadingFiles]);

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 bg-background">
      <div className="w-full max-w-3xl space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-semibold text-foreground">
            {getTimeBasedGreeting(userName)}
          </h1>
          <p className="text-lg text-muted-foreground">
            How can I help with your research today?
          </p>
        </div>

        <div className="space-y-3">
          {selectedFiles.length > 0 && (
            <div className="p-3 bg-muted rounded-lg">
              <span className="text-sm font-medium text-muted-foreground">
                {selectedFiles.length} file(s) selected
              </span>
              <div className="mt-2 space-y-2">
                {selectedFiles.map((file, index) => (
                  <div key={index} className="flex items-center gap-2 p-2 bg-background rounded border">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{file.name}</p>
                      <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemoveFile(index)}
                      className="h-6 w-6 p-0 hover:bg-destructive hover:text-destructive-foreground"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <StandardChatInput
            ref={inputRef}
            value={input}
            onChange={onInputChange}
            onSubmit={onSend}
            placeholder={isLoadingTemplates ? "Loading templates..." : "What would you like to know?"}
            disabled={uploadingFiles}
            isLoading={isLoading}
            showAttachment
            onAttachmentClick={() => fileInputRef.current?.click()}
            showVoice
            showWebSearch={!!onWebSearchToggle}
            webSearchEnabled={webSearchEnabled}
            onWebSearchToggle={onWebSearchToggle}
            showReasoning={!!onReasoningToggle}
            reasoningEnabled={reasoningEnabled}
            onReasoningToggle={onReasoningToggle}
            showAgentic={!!onAgenticToggle}
            agenticEnabled={agenticEnabled}
            onAgenticToggle={onAgenticToggle}
            templates={templates}
            selectedTemplateId={selectedTemplateId}
            onTemplateChange={onTemplateChange}
          />

          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={onFileSelect}
            className="hidden"
            accept="image/*,.pdf,.doc,.docx,.txt"
          />
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              onClick={() => onSuggestionClick(suggestion)}
              disabled={isLoading}
              className="px-4 py-2 text-sm bg-muted hover:bg-muted/80 text-foreground rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
