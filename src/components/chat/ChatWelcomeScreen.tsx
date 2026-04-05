import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Paperclip, Send, Loader2, X, Globe } from "lucide-react";
import { useRef, useEffect } from "react";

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
  // Web search toggle
  webSearchEnabled?: boolean;
  onWebSearchToggle?: () => void;
  // Model selector
  availableChatModels?: string[];
  selectedChatModel?: string;
  onChatModelChange?: (model: string) => void;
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

  if (hour < 12) {
    timeGreeting = "Good morning";
  } else if (hour < 17) {
    timeGreeting = "Good afternoon";
  } else {
    timeGreeting = "Good evening";
  }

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
  onKeyPress,
  onFileSelect,
  selectedFiles,
  onRemoveFile,
  isLoading,
  isLoadingTemplates,
  uploadingFiles,
  templates = [],
  selectedTemplateId,
  onTemplateChange,
  webSearchEnabled = false,
  onWebSearchToggle,
  availableChatModels = [],
  selectedChatModel,
  onChatModelChange,
}: ChatWelcomeScreenProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Focus input when loading completes
  useEffect(() => {
    if (!isLoadingTemplates && !uploadingFiles && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isLoadingTemplates, uploadingFiles]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSend();
    }
  };

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-4 bg-background">
      <div className="w-full max-w-3xl space-y-8">
        {/* Greeting */}
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-semibold text-foreground">
            {getTimeBasedGreeting(userName)}
          </h1>
          <p className="text-lg text-muted-foreground">
            How can I help with your research today?
          </p>
        </div>

        {/* Input Field */}
        <div className="space-y-3">
          {/* File Preview */}
          {selectedFiles.length > 0 && (
            <div className="p-3 bg-muted rounded-lg">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-muted-foreground">
                  {selectedFiles.length} file(s) selected
                </span>
              </div>
              <div className="space-y-2">
                {selectedFiles.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-2 p-2 bg-background rounded border"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{file.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatFileSize(file.size)}
                      </p>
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

          {/* Input Container - Two Row Layout */}
          <div className="border border-input rounded-lg bg-background shadow-sm focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={(e) => onInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isLoadingTemplates
                  ? "Loading templates..."
                  : "What would you like to know?"
              }
              className="min-h-[80px] max-h-[200px] resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-b-none text-base"
              disabled={uploadingFiles || isLoadingTemplates}
            />
            
            {/* Controls Row */}
            <div className="flex items-center justify-between px-3 py-2">
              {/* Left: Attachment + Web Search */}
              <div className="flex items-center gap-1">
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isLoading || uploadingFiles}
                        className="h-8 w-8 p-0 hover:bg-accent"
                      >
                        <Paperclip className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Attach files</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                
                {/* Web Search Toggle */}
                {onWebSearchToggle && (
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button 
                          variant={webSearchEnabled ? "default" : "ghost"}
                          size="sm" 
                          onClick={onWebSearchToggle} 
                          disabled={isLoading || uploadingFiles}
                          className={`h-8 px-2 gap-1 ${webSearchEnabled ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}
                        >
                          <Globe className="h-4 w-4" />
                          {webSearchEnabled && <span className="text-xs">Search</span>}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>
                        {webSearchEnabled ? 'Web search enabled' : 'Enable web search'}
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                )}
              </div>

              {/* Right: Model Dropdown + Send */}
              <div className="flex items-center gap-2">
                {templates.length > 0 && onTemplateChange && (
                  <Select
                    value={selectedTemplateId}
                    onValueChange={onTemplateChange}
                    disabled={isLoadingTemplates || isLoading}
                  >
                    <SelectTrigger className="h-8 w-auto min-w-[120px] text-xs bg-background">
                      <SelectValue placeholder="Template" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover z-50">
                      {templates.map((template) => (
                        <SelectItem key={template.id} value={template.id} className="text-xs">
                          {template.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {availableChatModels.length > 1 && onChatModelChange && (
                  <Select
                    value={selectedChatModel}
                    onValueChange={onChatModelChange}
                    disabled={isLoading || uploadingFiles}
                  >
                    <SelectTrigger className="h-8 w-auto min-w-[170px] text-xs bg-background">
                      <SelectValue placeholder="AI Model" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover z-50">
                      {availableChatModels.map((modelName) => (
                        <SelectItem key={modelName} value={modelName} className="text-xs">
                          {modelName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                
                <Button
                  onClick={onSend}
                  disabled={
                    isLoading ||
                    uploadingFiles ||
                    (!input.trim() && selectedFiles.length === 0) ||
                    isLoadingTemplates
                  }
                  size="sm"
                  className="h-8 px-3"
                >
                  {isLoading || uploadingFiles ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={onFileSelect}
            className="hidden"
            accept="image/*,.pdf,.doc,.docx,.txt"
          />
        </div>

        {/* Suggestion Chips */}
        <div className="flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((suggestion) => (
            <button
              key={suggestion}
              onClick={() => onSuggestionClick(suggestion)}
              disabled={isLoading || isLoadingTemplates}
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