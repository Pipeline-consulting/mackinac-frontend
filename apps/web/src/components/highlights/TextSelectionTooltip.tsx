import { Copy, Highlighter } from "lucide-react";
import { toast } from "sonner";

interface TextSelectionTooltipProps {
  selectedText: string;
  position: { x: number; y: number };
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
    } catch (error) {
      toast.error("Failed to copy text");
    }
  };

  const handleHighlight = () => {
    // Only call onHighlight - it handles snapshotting and cleanup
    // Do NOT call onDismiss here, as that clears the text before drawer can use it
    onHighlight();
  };

  return (
    <div
      className="fixed z-50 pointer-events-none"
      style={{
        left: position.x,
        top: position.y,
        transform: "translateX(-50%)",
      }}
    >
      <div className="pointer-events-auto bg-popover border border-border rounded-lg shadow-lg p-1 flex items-center gap-1">
      <button
        onClick={handleHighlight}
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
