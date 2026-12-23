import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { useRef, useEffect } from "react";
import { StandardChatInput, StandardChatInputRef } from "../StandardChatInput";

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
}

const SUGGESTIONS = [
  { label: "Summarize", prompt: "MCL 750.224f in plain English", query: "Summarize MCL 750.224f" },
  { label: "Compare", prompt: "How a regulation changed over time", query: "Compare regulation changes over time" },
  { label: "Find", prompt: "Administrative rules on licensing", query: "Find administrative rules on licensing" },
  { label: "Explain", prompt: "The history of education funding", query: "Explain the history of education funding" },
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
}: ChatWelcomeScreenProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<StandardChatInputRef>(null);
  const greeting = getTimeBasedGreeting(userName);
  const greetingPrefix = greeting.split(",")[0];
  const firstName = userName?.split(" ")[0] || "there";

  useEffect(() => {
    if (!uploadingFiles) {
      inputRef.current?.focus();
    }
  }, [uploadingFiles]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-background px-6 py-10">
      <div className="w-full max-w-[720px] space-y-7">
        <div className="space-y-2 text-center">
          <h1 className="text-[32px] font-semibold tracking-tight text-foreground sm:text-[40px]">
            {greetingPrefix},{" "}
            <span
              className="font-normal italic text-primary"
              style={{ fontFamily: '"Instrument Serif", Georgia, serif' }}
            >
              {firstName}
            </span>
          </h1>
          <p className="text-base text-muted-foreground">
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

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion.label}
              onClick={() => onSuggestionClick(suggestion.query)}
              disabled={isLoading}
              className="flex min-h-[92px] flex-col items-start justify-center gap-1.5 rounded-[14px] border border-border bg-card px-4 py-3 text-left transition-colors hover:bg-accent/50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="text-xs font-medium text-primary">{suggestion.label}</span>
              <span className="text-sm leading-5 text-foreground">{suggestion.prompt}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
