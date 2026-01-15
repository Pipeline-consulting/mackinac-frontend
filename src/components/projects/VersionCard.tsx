import { FileText, Check } from "lucide-react";
import { DocumentVersion } from "@/contexts/ProjectsContext";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

interface VersionCardProps {
  version: DocumentVersion;
  isActive?: boolean;
  onClick?: () => void;
}

export function VersionCard({ version, isActive, onClick }: VersionCardProps) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-start gap-3 p-3 rounded-lg transition-colors text-left",
        isActive 
          ? "bg-primary/10 border border-primary/30" 
          : "bg-muted/50 hover:bg-muted"
      )}
    >
      <div className={cn(
        "w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0",
        isActive 
          ? "bg-primary text-primary-foreground" 
          : "bg-background border border-border"
      )}>
        {isActive ? (
          <Check className="h-4 w-4" />
        ) : (
          <FileText className="h-4 w-4 text-muted-foreground" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Version {version.versionNumber}</span>
          <span className="text-xs text-muted-foreground">
            {formatDistanceToNow(new Date(version.createdAt), { addSuffix: true })}
          </span>
        </div>
        <p className="text-xs text-muted-foreground truncate mt-0.5">
          {version.changeDescription}
        </p>
      </div>
    </button>
  );
}
