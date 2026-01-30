import { useNavigate } from "react-router-dom";
import { FileText, ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Project } from "@/contexts/ProjectsContext";
import { formatDistanceToNow } from "date-fns";

interface ProjectCardProps {
  project: Project;
  documentCount: number;
}

export function ProjectCard({ project, documentCount }: ProjectCardProps) {
  const navigate = useNavigate();

  const handleClick = () => {
    navigate(`/projects/${project.id}`);
  };

  return (
    <Card
      className="cursor-pointer transition-all hover:shadow-md hover:border-primary/20 group overflow-hidden"
      onClick={handleClick}
    >
      {/* Cover image header */}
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
