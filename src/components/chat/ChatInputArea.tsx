import { useRef, forwardRef, useImperativeHandle } from "react";
import { Send, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface ChatInputAreaProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  showAttachment?: boolean;
  onAttachmentClick?: () => void;
  className?: string;
}

export interface ChatInputAreaRef {
  focus: () => void;
}

export const ChatInputArea = forwardRef<ChatInputAreaRef, ChatInputAreaProps>(
  function ChatInputArea(
    {
      value,
      onChange,
      onSubmit,
      placeholder = "Type your message...",
      disabled = false,
      isLoading = false,
      showAttachment = false,
      onAttachmentClick,
      className,
    },
    ref
  ) {
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useImperativeHandle(ref, () => ({
      focus: () => textareaRef.current?.focus(),
    }));

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        onSubmit();
      }
    };

    return (
      <div className={cn("p-4 bg-white", className)}>
        <div className="max-w-3xl mx-auto">
          <div className="border border-input rounded-lg bg-white focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
            <Textarea
              ref={textareaRef}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className="min-h-[60px] max-h-[200px] resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-b-none"
              disabled={disabled || isLoading}
            />

            {/* Controls Row */}
            <div className="flex items-center justify-between px-3 py-2 bg-white rounded-b-lg">
              {/* Left: Attachment (optional) */}
              {showAttachment ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onAttachmentClick}
                  disabled={isLoading}
                  className="h-8 w-8 p-0 hover:bg-accent"
                  type="button"
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
              ) : (
                <div />
              )}

              {/* Right: Send */}
              <Button
                size="sm"
                onClick={onSubmit}
                disabled={!value.trim() || isLoading || disabled}
                className="h-8 px-4"
                type="button"
              >
                <Send className="h-4 w-4 mr-2" />
                Send
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
