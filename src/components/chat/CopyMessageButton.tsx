import { useRef } from "react";
import { ChevronDown, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { copyRenderedMessage } from "@/utils/chatCopy";
import { cn } from "@/lib/utils";

interface CopyMessageButtonProps {
  /** `sm` is the compact size used in the project chat panel. */
  size?: "md" | "sm";
}

/**
 * Copies the rendered answer of the message it sits in, never the raw source:
 * readable text with link labels only, plus the same answer as HTML with real
 * links. The menu adds "Copy with sources", which numbers the links and lists
 * their URLs at the end. The message marks its text with `data-copy-root` (PIP-1399).
 */
export function CopyMessageButton({ size = "md" }: CopyMessageButtonProps) {
  const anchor = useRef<HTMLSpanElement>(null);
  const compact = size === "sm";

  const copy = (withSources: boolean) => {
    if (!anchor.current) return;
    // Started synchronously: Safari only allows a clipboard write inside the click.
    copyRenderedMessage(anchor.current, { withSources })
      .then((copied) => {
        if (!copied) toast.error("Nothing to copy yet");
        else toast.success(withSources ? "Copied with sources" : "Copied to clipboard");
      })
      .catch(() => toast.error("Unable to copy to clipboard."));
  };

  const buttonClass = cn(
    "p-0 text-muted-foreground hover:text-primary hover:bg-primary/10",
    compact ? "h-6" : "h-8"
  );

  return (
    <span ref={anchor} className="inline-flex items-center">
      <Button
        variant="ghost"
        size="sm"
        onClick={() => copy(false)}
        className={cn(buttonClass, compact ? "w-6" : "w-8")}
        title="Copy message"
        aria-label="Copy message"
      >
        <Copy className={compact ? "h-3 w-3" : "h-4 w-4"} />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={cn(buttonClass, compact ? "w-4" : "w-5")}
            title="More copy options"
            aria-label="More copy options"
          >
            <ChevronDown className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => copy(false)}>Copy</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => copy(true)}>Copy with sources</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
}
