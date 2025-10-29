import { FileText, Image as ImageIcon, File, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface FileCardProps {
  name: string;
  size: number;
  type: string;
  url?: string;
  onRemove?: () => void;
  showRemove?: boolean;
}

export const FileCard = ({ 
  name, 
  size, 
  type, 
  url, 
  onRemove, 
  showRemove = false 
}: FileCardProps) => {
  const getFileIcon = () => {
    if (type.startsWith('image/')) return ImageIcon;
    if (type.includes('pdf')) return FileText;
    return File;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const FileIcon = getFileIcon();
  
  const content = (
    <div className="flex items-center gap-2 p-2 bg-background rounded border w-full md:max-w-[250px]">
      <FileIcon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{name}</p>
        <p className="text-xs text-muted-foreground">{formatFileSize(size)}</p>
      </div>
      {showRemove && onRemove && (
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={(e) => {
            e.preventDefault();
            onRemove();
          }}
          className="h-6 w-6 p-0 hover:bg-destructive hover:text-destructive-foreground"
        >
          <X className="h-3 w-3" />
        </Button>
      )}
    </div>
  );

  // If there's a URL, make it clickable
  if (url && !showRemove) {
    return (
      <a 
        href={url} 
        target="_blank" 
        rel="noopener noreferrer"
        className="hover:opacity-80 transition-opacity"
      >
        {content}
      </a>
    );
  }

  return content;
};
