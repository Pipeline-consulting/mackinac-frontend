import { Link } from "react-router-dom";
import { Bookmark } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";

interface ImprovedDocumentCardProps {
  document: any;
  source?: 'Code' | 'Law';
  showBreadcrumb: boolean;
  showSourceBadge: boolean;
  isSaved: boolean;
  onSave: () => void;
}

export function ImprovedDocumentCard({ 
  document, 
  source, 
  showBreadcrumb, 
  showSourceBadge,
  isSaved,
  onSave 
}: ImprovedDocumentCardProps) {
  return (
    <Link to={`/regulation/${document.id}?from=library-v2`}>
      <div className="relative bg-card rounded-xl border border-border p-6 hover:shadow-lg hover:border-primary hover:scale-[1.02] transition-all cursor-pointer h-full">
        {/* Source Badge */}
        {showSourceBadge && source && (
          <span className={`absolute top-4 right-4 px-3 py-1 rounded-full text-xs font-semibold ${
            source === 'Code' 
              ? 'bg-blue-500 text-white' 
              : 'bg-green-500 text-white'
          }`}>
            {source}
          </span>
        )}
        
        {/* Save Button */}
        <button 
          className={`absolute top-4 ${showSourceBadge ? 'right-20' : 'right-4'}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSave();
          }}
        >
          <Bookmark className={`h-5 w-5 ${isSaved ? 'fill-primary text-primary' : 'text-muted-foreground'}`} />
        </button>
        
        {/* Title */}
        <h3 className="text-lg font-semibold mb-2 pr-20">
          {document.title}
        </h3>
        
        {/* Breadcrumb */}
        {showBreadcrumb && (
          <p className="text-sm text-muted-foreground mb-3">
            {document.department} › {document.division}
          </p>
        )}
        
        {/* Status & Date */}
        <div className="flex items-center gap-2 mb-3">
          <StatusBadge status={document.status} />
          <span className="text-xs text-muted-foreground">
            Filed: {document.filed}
          </span>
        </div>
        
        {/* Description */}
        <p className="text-sm text-muted-foreground line-clamp-3">
          {document.description}
        </p>
      </div>
    </Link>
  );
}
