import { ImprovedDocumentCard } from "./ImprovedDocumentCard";

interface DocumentGridProps {
  documents: any[];
  showSourceBadge?: boolean;
  showBreadcrumb?: boolean;
  savedRegulations: string[];
  onSave: (id: string) => void;
}

export function DocumentGrid({ 
  documents, 
  showSourceBadge = false, 
  showBreadcrumb = true,
  savedRegulations,
  onSave
}: DocumentGridProps) {
  if (documents.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">No documents found</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {documents.map((doc) => (
        <ImprovedDocumentCard
          key={doc.id}
          document={doc}
          source={doc.source}
          showSourceBadge={showSourceBadge}
          showBreadcrumb={showBreadcrumb}
          isSaved={savedRegulations.includes(doc.id)}
          onSave={() => onSave(doc.id)}
        />
      ))}
    </div>
  );
}
