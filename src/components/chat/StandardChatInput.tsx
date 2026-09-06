import { useRef, forwardRef, useImperativeHandle, useCallback } from "react";
import { Send, Paperclip, Globe, Brain, Mic, MicOff, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useVoiceTranscription } from "@/hooks/useVoiceTranscription";

interface PromptTemplate {
  id: string;
  name: string;
  is_active?: boolean;
}

export interface StandardChatInputProps {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  autoFocus?: boolean;
  className?: string;

  showAttachment?: boolean;
  onAttachmentClick?: () => void;

  showVoice?: boolean;

  showWebSearch?: boolean;
  webSearchEnabled?: boolean;
  onWebSearchToggle?: () => void;

  showReasoning?: boolean;
  reasoningEnabled?: boolean;
  onReasoningToggle?: () => void;

  showAgentic?: boolean;
  agenticEnabled?: boolean;
  onAgenticToggle?: () => void;

  templates?: PromptTemplate[];
  selectedTemplateId?: string;
  onTemplateChange?: (id: string) => void;
}

export interface StandardChatInputRef {
  focus: () => void;
}

const formatDuration = (seconds: number): string => {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
};

export const StandardChatInput = forwardRef<StandardChatInputRef, StandardChatInputProps>(
  function StandardChatInput(
    {
      value,
      onChange,
      onSubmit,
      placeholder = "Type your message...",
      disabled = false,
      isLoading = false,
      autoFocus = false,
      className,
      showAttachment = false,
      onAttachmentClick,
      showVoice = true,
      showWebSearch = false,
      webSearchEnabled = true,
      onWebSearchToggle,
      showReasoning = false,
      reasoningEnabled = false,
      onReasoningToggle,
      showAgentic = false,
      agenticEnabled = false,
      onAgenticToggle,
      templates = [],
      selectedTemplateId,
      onTemplateChange,
    },
    ref
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useImperativeHandle(ref, () => ({
      focus: () => textareaRef.current?.focus(),
    }));

    const handleTranscript = useCallback(
      (text: string) => {
        onChange(value ? `${value} ${text}` : text);
      },
      [value, onChange]
    );

    const { isRecording, isProcessing, recordingDuration, startRecording, stopRecording } =
      useVoiceTranscription({ onTranscript: handleTranscript });

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        onSubmit();
      }
    };

    const handleVoiceClick = () => {
      if (isRecording) stopRecording();
      else startRecording();
    };

    const hasLeftControls = showAttachment || showVoice || showWebSearch || showReasoning || showAgentic;
    const hasRightControls = templates.length > 0;
    const isInputDisabled = disabled || isLoading || isRecording || isProcessing;
    const isSendDisabled = !value.trim() || isLoading || disabled || isRecording || isProcessing;

    return (
      <div className={cn("w-full", className)}>
        <div className="border border-input rounded-lg bg-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <Textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isProcessing ? "Transcribing..." : placeholder}
            className="min-h-[60px] max-h-[200px] resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-b-none text-base"
            disabled={isInputDisabled}
            autoFocus={autoFocus}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            {/* Left controls */}
            <div className="flex items-center gap-1">
              {showAttachment && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={onAttachmentClick}
                        disabled={isLoading || isRecording}
                        className="h-9 w-9 p-0 sm:h-8 sm:w-8 hover:bg-accent"
                        type="button"
                      >
                        <Paperclip className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>Attach files</TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}

              {showWebSearch && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant={webSearchEnabled ? "default" : "ghost"}
                        size="sm"
                        onClick={onWebSearchToggle}
                        disabled={isLoading || isRecording}
                        className={cn(
                          "h-9 px-2 gap-1 sm:h-8",
                          webSearchEnabled ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                        )}
                        type="button"
                      >
                        <Globe className="h-4 w-4" />
                        {webSearchEnabled && <span className="text-xs hidden sm:inline">Search</span>}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {webSearchEnabled ? "Web search enabled" : "Enable web search"}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}

              {showReasoning && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant={reasoningEnabled && !agenticEnabled ? "default" : "ghost"}
                        size="sm"
                        onClick={onReasoningToggle}
                        disabled={isLoading || isRecording || agenticEnabled}
                        className={cn(
                          "h-9 px-2 gap-1 sm:h-8",
                          reasoningEnabled && !agenticEnabled ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                        )}
                        type="button"
                      >
                        <Brain className="h-4 w-4" />
                        {reasoningEnabled && !agenticEnabled && <span className="text-xs hidden sm:inline">Think</span>}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {agenticEnabled
                        ? "Think is unused in Agent mode"
                        : reasoningEnabled
                          ? "Thinking enabled"
                          : "Enable thinking"}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}

              {showAgentic && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant={agenticEnabled ? "default" : "ghost"}
                        size="sm"
                        onClick={onAgenticToggle}
                        disabled={isLoading || isRecording}
                        className={cn(
                          "h-9 px-2 gap-1 sm:h-8",
                          agenticEnabled ? "bg-primary text-primary-foreground" : "hover:bg-accent"
                        )}
                        type="button"
                      >
                        <Sparkles className="h-4 w-4" />
                        {agenticEnabled && <span className="text-xs hidden sm:inline">Agent</span>}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {agenticEnabled ? "Agent mode (experimental)" : "Enable Agent mode (experimental)"}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}

              {showVoice && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant={isRecording ? "destructive" : "ghost"}
                        size="sm"
                        onClick={handleVoiceClick}
                        disabled={isLoading || isProcessing}
                        className={cn(
                          "h-9 px-2 gap-1 sm:h-8",
                          isRecording ? "" : "hover:bg-accent"
                        )}
                        type="button"
                      >
                        {isProcessing ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : isRecording ? (
                          <>
                            <MicOff className="h-4 w-4" />
                            <span className="text-xs tabular-nums">{formatDuration(recordingDuration)}</span>
                          </>
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {isProcessing ? "Transcribing..." : isRecording ? "Stop recording" : "Record voice"}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}

              {!hasLeftControls && <div />}
            </div>

            {/* Right controls */}
            <div className="flex items-center gap-2">
              {hasRightControls && (
                <Select
                  value={selectedTemplateId}
                  onValueChange={onTemplateChange}
                  disabled={isLoading || isRecording}
                >
                  <SelectTrigger className="h-9 w-auto min-w-[120px] text-xs bg-background sm:h-8">
                    <SelectValue placeholder="Template" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover z-50">
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id} className="text-xs">
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Button
                size="sm"
                onClick={onSubmit}
                disabled={isSendDisabled}
                className="h-9 px-3 sm:h-8"
                type="button"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
