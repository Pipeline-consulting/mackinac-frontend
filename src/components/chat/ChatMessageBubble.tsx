import { Bot } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface ChatMessageBubbleProps {
  role: "user" | "assistant";
  content: string;
  avatarUrl?: string;
  userName?: string;
  isStreaming?: boolean;
  className?: string;
}

export function ChatMessageBubble({
  role,
  content,
  avatarUrl,
  userName,
  isStreaming,
  className,
}: ChatMessageBubbleProps) {
  const isUser = role === "user";

  if (isUser) {
    return (
      <div className={cn("flex gap-3 justify-end", className)}>
        <div className="flex items-start gap-3 max-w-2xl p-3 rounded-lg bg-muted">
          <div className="flex-1">
            <p className="text-sm text-foreground whitespace-pre-wrap">{content}</p>
          </div>
          <Avatar className="w-8 h-8 flex-shrink-0">
            <AvatarImage src={avatarUrl || "/default-avatar.jpg"} alt="User" />
            <AvatarFallback>{userName?.charAt(0) || "U"}</AvatarFallback>
          </Avatar>
        </div>
      </div>
    );
  }

  // AI/Assistant message
  return (
    <div className={cn("flex gap-3 justify-start", className)}>
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
        <Bot className="h-4 w-4 text-primary-foreground" />
      </div>
      <div className="flex-1 max-w-3xl">
        {isStreaming && !content ? (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <div className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </div>
            <span className="text-muted-foreground text-sm">Thinking...</span>
          </div>
        ) : (
          <div className="prose prose-sm max-w-none dark:prose-invert prose-headings:font-semibold prose-p:leading-relaxed">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {content}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}
