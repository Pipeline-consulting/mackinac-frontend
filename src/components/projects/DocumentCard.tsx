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
      <CardContent className="p-4">
        <div className="flex items-center gap-4">
          {/* Icon */}
          <FileText className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          
          {/* Title and description */}
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-foreground truncate">
              {document.title}
            </h3>
            {document.description && (
              <p className="text-sm text-muted-foreground truncate">
                {document.description}
              </p>
            )}
          </div>

          {/* Status */}
          <Badge className={`text-xs flex-shrink-0 ${getStatusColor(document.status)}`}>
            {document.status === "complete" ? "Complete" : document.status === "generating" ? "Generating..." : "Draft"}
          </Badge>

          {/* Word count */}
          <div className="text-sm text-muted-foreground flex-shrink-0 w-24 text-right">
            {document.wordCount > 0 ? (
              <span>{document.wordCount.toLocaleString()} words</span>
            ) : (
              <span>No content</span>
            )}
          </div>

          {/* Updated time */}
          <span className="text-xs text-muted-foreground flex-shrink-0 w-32 text-right hidden sm:block">
            Updated {formatDistanceToNow(new Date(document.updatedAt), { addSuffix: true })}
          </span>

          {/* Arrow */}
          <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors flex-shrink-0" />
        </div>
      </CardContent>
    </Card>
  );
}
