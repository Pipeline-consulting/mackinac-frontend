import { useState, useCallback, useEffect } from "react";
import { ExternalLink, X } from "lucide-react";

interface LinkTooltip {
  href: string;
  x: number;
  y: number;
}

interface DocumentLinkWrapperProps {
  children: React.ReactNode;
  className?: string;
}

export function DocumentLinkWrapper({ children, className }: DocumentLinkWrapperProps) {
  const [tooltip, setTooltip] = useState<LinkTooltip | null>(null);

  const handleClick = useCallback((e: React.MouseEvent) => {
    const link = (e.target as HTMLElement).closest("a") as HTMLAnchorElement | null;
    if (!link) return;
    const rawHref = link.getAttribute("href");
    if (!rawHref) return;
    // Only intercept external http/https links — let internal paths and fragments work normally
    if (!rawHref.startsWith("http://") && !rawHref.startsWith("https://")) return;
    e.preventDefault();
    e.stopPropagation();
    setTooltip({ href: link.href || rawHref, x: e.clientX, y: e.clientY });
  }, []);

  useEffect(() => {
    if (!tooltip) return;
    const dismiss = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest("[data-link-tooltip]")) {
        setTooltip(null);
      }
    };
    document.addEventListener("mousedown", dismiss);
    return () => document.removeEventListener("mousedown", dismiss);
  }, [tooltip]);

  return (
    <div className={className} onClick={handleClick}>
      {children}
      {tooltip && (
        <div
          data-link-tooltip
          className="fixed z-50 pointer-events-none"
          style={{ left: tooltip.x, top: tooltip.y, transform: "translateX(-50%)" }}
        >
          <div className="pointer-events-auto bg-popover border border-border rounded-lg shadow-lg p-1 flex items-center gap-1">
            <button
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-sm text-foreground hover:bg-muted rounded-md transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                window.open(tooltip.href, "_blank", "noopener,noreferrer");
                setTooltip(null);
              }}
            >
              <ExternalLink className="h-4 w-4" />
              <span>Open in new tab</span>
            </button>
            <div className="w-px h-5 bg-border" />
            <button
              className="flex items-center px-1.5 py-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-md transition-colors"
              onClick={(e) => {
                e.stopPropagation();
                setTooltip(null);
              }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
