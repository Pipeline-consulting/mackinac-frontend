import { X, FileText, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useResourcePanel } from "@/contexts/ResourcePanelContext";
import { constructSourceUrl } from "@/utils/urlUtils";
import { useNavigate } from "react-router-dom";

interface DocumentContextBannerProps {
  docId: string;
  source?: string;
  sectionNumber?: string;
  title?: string;
  onDismiss: () => void;
}

export function DocumentContextBanner({
  docId,
  source,
  sectionNumber,
  title,
  onDismiss,
}: DocumentContextBannerProps) {
  const navigate = useNavigate();
  const { openResource } = useResourcePanel();
  
  // Construct the official state website URL if we have the necessary data
  const officialUrl = constructSourceUrl(source, sectionNumber, undefined);

  const handleViewDocument = () => {
    navigate(`/regulations/${docId}`);
  };

  const handleOfficialClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!officialUrl) return;
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    openResource({
      url: officialUrl,
      title: sectionNumber ? `§ ${sectionNumber}` : title,
      opener: e.currentTarget,
    });
  };

  return (
    <div className="border-b bg-blue-50 dark:bg-blue-950/30 px-4 py-2.5 flex items-center gap-3">
      <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
      
      <div className="flex-1 min-w-0 flex items-center gap-2 flex-wrap">
        <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
          Discussing:
        </span>
        
        {title && (
          <span className="text-sm text-blue-800 dark:text-blue-200">
            {title}
          </span>
        )}
        
        {sectionNumber && officialUrl && (
          <a
            href={officialUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOfficialClick}
            className="text-sm font-medium text-blue-700 dark:text-blue-300 hover:underline flex items-center gap-1"
          >
            § {sectionNumber}
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
        
        {sectionNumber && !officialUrl && (
          <span className="text-sm font-medium text-blue-700 dark:text-blue-300">
            § {sectionNumber}
          </span>
        )}
        
        {title && (
          <span className="text-sm text-blue-700 dark:text-blue-300 truncate">
            - {title}
          </span>
        )}
      </div>
      
      <Button
        variant="ghost"
        size="sm"
        onClick={handleViewDocument}
        className="text-blue-700 dark:text-blue-300 hover:text-blue-900 dark:hover:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-900/50 h-8 px-3 flex-shrink-0"
      >
        View Full Document
      </Button>
      
      <Button
        variant="ghost"
        size="icon"
        onClick={onDismiss}
        className="h-8 w-8 text-blue-600 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-100 hover:bg-blue-100 dark:hover:bg-blue-900/50 flex-shrink-0"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}
