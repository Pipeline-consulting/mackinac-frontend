import { FileText } from "lucide-react";
import { DocumentVersion } from "@/contexts/ProjectsContext";
import { formatDistanceToNow } from "date-fns";

interface VersionCardProps {
  version: DocumentVersion;
}

export function VersionCard({ version }: VersionCardProps) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors">
      <div className="w-8 h-8 rounded-full bg-background border border-border flex items-center justify-center flex-shrink-0">
        <FileText className="h-4 w-4 text-muted-foreground" />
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
    </div>
  );
}
