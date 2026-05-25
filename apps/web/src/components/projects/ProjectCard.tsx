import { useNavigate } from "react-router-dom";
import { FileText, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Project } from "@/contexts/ProjectsContext";
import { formatDistanceToNow } from "date-fns";

interface ProjectCardProps {
  project: Project;
  documentCount: number;
  viewMode?: "grid" | "list";
}

export function ProjectCard({ project, documentCount, viewMode = "grid" }: ProjectCardProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    navigate(`/projects/${project.id}`);
  };

  if (viewMode === "list") {
    return (
      <Card
        className="cursor-pointer transition-all hover:shadow-md hover:border-primary/20 group overflow-hidden"
        onClick={handleClick}
      >
        <div className="flex items-center gap-4 p-3">
          {project.coverImageUrl ? (
            <div className="h-14 w-20 flex-shrink-0 overflow-hidden rounded">
              <img
                src={project.coverImageUrl}
                alt={`${project.title} cover`}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="h-14 w-20 flex-shrink-0 rounded bg-muted flex items-center justify-center">
              <FileText className="h-5 w-5 text-muted-foreground" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-base text-foreground line-clamp-1">{project.title}</h3>
            {project.description && (
              <p className="text-muted-foreground text-sm line-clamp-1">{project.description}</p>
            )}
          </div>
          <div className="flex items-center gap-4 flex-shrink-0 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <FileText className="h-4 w-4" />
              {documentCount} {documentCount === 1 ? "document" : "documents"}
            </span>
            <span className="text-xs">Updated {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}</span>
            <ArrowRight className="h-4 w-4 group-hover:text-primary transition-colors" />
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card
      className="cursor-pointer transition-all hover:shadow-md hover:border-primary/20 group overflow-hidden"
      onClick={handleClick}
    >
      {project.coverImageUrl && (
        <div className="h-24 w-full overflow-hidden">
          <img
            src={project.coverImageUrl}
            alt={`${project.title} cover`}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      <CardContent className="p-5">
        <div className="space-y-3">
          <h3 className="font-semibold text-lg text-foreground line-clamp-1">
            {project.title}
          </h3>

          {project.description && (
            <p className="text-muted-foreground text-sm line-clamp-2">
              {project.description}
            </p>
          )}

          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <FileText className="h-4 w-4" />
            <span>{documentCount} {documentCount === 1 ? "document" : "documents"}</span>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-border">
            <span className="text-xs text-muted-foreground">
              Updated {formatDistanceToNow(new Date(project.updatedAt), { addSuffix: true })}
            </span>
            <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
