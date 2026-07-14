import { useState } from "react";
import { BookOpen, ExternalLink } from "lucide-react";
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
  const isInternal = Boolean(url && !url.startsWith("http"));
  const domain = url && !isInternal ? getDomain(url) : null;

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
        {(domain || isInternal || relevanceScore !== undefined) && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {isInternal ? (
              <>
                <BookOpen className="h-3 w-3 shrink-0" />
                <span className="truncate">Michigan Law</span>
              </>
            ) : domain ? (
              <>
                <ExternalLink className="h-3 w-3 shrink-0" />
                <span className="truncate">{domain}</span>
              </>
            ) : null}
            {relevanceScore !== undefined && (
              <span className="ml-auto shrink-0 bg-primary/10 text-primary rounded px-1.5 py-0.5 text-[10px] font-medium">
                {(relevanceScore * 100).toFixed(0)}% match
              </span>
            )}
          </div>
        )}
        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-5">
          {snippet || <span className="italic opacity-60">No preview available.</span>}
        </p>
      </HoverCardContent>
    </HoverCard>
  );
}
