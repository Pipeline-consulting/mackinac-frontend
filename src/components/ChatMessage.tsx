
import React from "react";
import { User, MessageSquare } from "lucide-react";
import { ChatMessage as ChatMessageType } from "../types";
import { cn } from "@/lib/utils";

interface ChatMessageProps {
  message: ChatMessageType;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.sender === "user";
  
  return (
    <div className={cn(
      "flex gap-3 p-4",
      isUser ? "bg-muted/50" : "bg-background"
    )}>
      <div className={cn(
        "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0",
        isUser ? "bg-primary/10 text-primary" : "bg-primary text-primary-foreground"
      )}>
        {isUser ? <User className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
      </div>
      
      <div className="flex-1">
        <div className="font-medium mb-1">
          {isUser ? "You" : "AI Agent"}
          <span className="font-normal text-xs text-muted-foreground ml-2">
            {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
        <div className="text-sm whitespace-pre-wrap">{message.content}</div>
      </div>
    </div>
  );
}
