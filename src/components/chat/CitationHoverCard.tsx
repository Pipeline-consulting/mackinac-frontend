import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";

interface CitationHoverCardProps {
  title: string;
  url?: string;
  snippet?: string;
  relevanceScore?: number;
  children: React.ReactNode;
}

function getDomain(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function CitationHoverCard({ title, url, snippet, relevanceScore, children }: CitationHoverCardProps) {
  const [open, setOpen] = useState(false);
  const domain = url ? getDomain(url) : null;

  return (
    <HoverCard open={open} onOpenChange={setOpen} openDelay={300} closeDelay={100}>
      <HoverCardTrigger asChild onClick={(e) => {
        if (window.matchMedia("(pointer: coarse)").matches) {
          e.preventDefault();
          setOpen(o => !o);
        }
      }}>{children}</HoverCardTrigger>
      <HoverCardContent className="w-80 p-3 space-y-2" side="top" align="start">
        <p className="text-sm font-semibold leading-snug">{title}</p>
        {(domain || relevanceScore !== undefined) && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {domain && (
              <>
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="truncate">{domain}</span>
              </>
            )}
            {relevanceScore !== undefined && (
              <span className="ml-auto shrink-0 bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px] font-medium">
                {(relevanceScore * 100).toFixed(0)}% match
              </span>
            )}
          </div>
        )}
        {snippet && (
          <p className="text-xs text-muted-foreground leading-relaxed line-clamp-5">
            {snippet}
          </p>
        )}
      </HoverCardContent>
    </HoverCard>
  );
}
