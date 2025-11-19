import { Button } from "@/components/ui/button";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";

interface ChatScrollButtonProps {
  onClick: () => void;
  show: boolean;
  unreadCount?: number;
}

export function ChatScrollButton({ onClick, show, unreadCount }: ChatScrollButtonProps) {
  if (!show) return null;

  return (
    <div className="fixed bottom-24 right-8 z-50 animate-fade-in">
      <Button
        onClick={onClick}
        size="icon"
        className="h-10 w-10 rounded-full bg-background/80 backdrop-blur-sm border border-border shadow-lg hover:bg-accent hover:scale-110 transition-all duration-200"
        aria-label="Scroll to bottom"
      >
        <ChevronDown className="h-5 w-5" />
        {unreadCount && unreadCount > 0 && (
          <Badge 
            variant="destructive" 
            className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-[10px] animate-pulse"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </Badge>
        )}
      </Button>
    </div>
  );
}
