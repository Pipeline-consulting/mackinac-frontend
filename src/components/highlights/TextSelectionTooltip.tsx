import { Copy, Highlighter } from "lucide-react";
import { toast } from "sonner";

interface TextSelectionTooltipProps {
  selectedText: string;
  position: { x: number; y: number; yBottom?: number };
  onHighlight: () => void;
  onDismiss: () => void;
}

export function TextSelectionTooltip({
  selectedText,
  position,
  onHighlight,
  onDismiss,
}: TextSelectionTooltipProps) {
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(selectedText);
      toast.success("Copied to clipboard");
      onDismiss();
    } catch {
      toast.error("Failed to copy text");
    }
  };

  // Keep tooltip within horizontal viewport bounds.
  const clampedX = Math.max(
    80,
    Math.min(window.innerWidth - 80, position.x)
  );

  // Show above the selection when there is enough room; flip below when near
  // the top of the viewport. The tooltip is ~44 px tall so 60 px is a safe threshold.
  const showAbove = position.y > 60;
  const top = showAbove
    ? position.y - 6                              // tooltip bottom lands 6 px above selection top
    : (position.yBottom ?? position.y + 24) + 6; // tooltip top lands 6 px below selection bottom

  return (
    <div
      className="fixed z-50 pointer-events-none"
      style={{
        left: clampedX,
        top,
        transform: showAbove
          ? "translateX(-50%) translateY(-100%)"
          : "translateX(-50%)",
      }}
    >
      <div className="pointer-events-auto bg-popover border border-border rounded-lg shadow-lg p-1 flex items-center gap-1">
        <button
          onClick={onHighlight}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-sm text-foreground hover:bg-muted rounded-md transition-colors"
        >
          <Highlighter className="h-4 w-4" />
          <span>Highlight</span>
        </button>
        <div className="w-px h-5 bg-border" />
        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-sm text-foreground hover:bg-muted rounded-md transition-colors"
        >
          <Copy className="h-4 w-4" />
          <span>Copy</span>
        </button>
      </div>
    </div>
  );
}
