import { useNavigate } from "react-router-dom";
import { FileText, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ProjectDocument } from "@/contexts/ProjectsContext";
import { formatDistanceToNow } from "date-fns";

interface DocumentCardProps {
  document: ProjectDocument;
  projectId: string;
}

export function DocumentCard({ document, projectId }: DocumentCardProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    navigate(`/projects/${projectId}/documents/${document.id}`);
  };

  const getStatusColor = (status: ProjectDocument["status"]) => {
    switch (status) {
      case "complete":
        return "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200";
      case "generating":
        return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200";
      case "draft":
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  return (
    <Card
      className="cursor-pointer transition-all hover:shadow-md hover:border-primary/20 group"
      onClick={handleClick}
    >
      <CardContent className="p-5">
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0" />
              <h3 className="font-semibold text-foreground line-clamp-1">
                {document.title}
              </h3>
            </div>
          </div>

          {document.description && (
            <p className="text-sm text-muted-foreground line-clamp-2">
              {document.description}
            </p>
          )}

          <div className="flex items-center gap-2 flex-wrap">
            <Badge className={`text-xs ${getStatusColor(document.status)}`}>
              {document.status === "complete" ? "Complete" : document.status === "generating" ? "Generating..." : "Draft"}
            </Badge>
          </div>

          <div className="text-sm text-muted-foreground">
            {document.wordCount > 0 ? (
              <span>{document.wordCount.toLocaleString()} words</span>
            ) : (
              <span>No content yet</span>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <span className="text-xs text-muted-foreground">
              Updated {formatDistanceToNow(new Date(document.updatedAt), { addSuffix: true })}
            </span>
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
