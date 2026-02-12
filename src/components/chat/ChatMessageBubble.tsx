import { useEffect, useRef, useState } from "react";
import { Bot } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { StreamingTimer } from "@/components/chat/StreamingTimer";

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
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    if (isStreaming && !content) {
      if (!startRef.current) {
        startRef.current = Date.now();
        setElapsedSeconds(0);
      }

      const timer = window.setInterval(() => {
        if (!startRef.current) return;
        const next = Math.floor((Date.now() - startRef.current) / 1000);
        setElapsedSeconds(next);
      }, 1000);

      return () => window.clearInterval(timer);
    }

    startRef.current = null;
    setElapsedSeconds(0);
    return undefined;
  }, [isStreaming, content]);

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
      <div className="relative flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
        <Bot
          className={cn(
            "h-4 w-4 text-primary-foreground",
            isStreaming && !content && "opacity-30"
          )}
        />
        {isStreaming && !content && (
          <span className="absolute text-[10px] font-semibold text-primary-foreground tabular-nums leading-none">
            {elapsedSeconds}s
          </span>
        )}
      </div>
      <div className="flex-1 max-w-3xl">
        {isStreaming && !content ? (
          <StreamingTimer isRunning={true} />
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
