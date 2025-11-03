import { ImprovedDocumentCard } from "./ImprovedDocumentCard";

interface DocumentGridProps {
  documents: any[];
  showSourceBadge?: boolean;
  showBreadcrumb?: boolean;
  savedRegulations: string[];
  onSave: (id: string) => void;
  mode?: 'combined' | 'mac' | 'mcl';
  hasSearch?: boolean;
}

export function DocumentGrid({ 
  documents, 
  showSourceBadge = false, 
  showBreadcrumb = true,
  savedRegulations,
  onSave,
  mode,
  hasSearch = false
}: DocumentGridProps) {
  const getEmptyMessage = () => {
    if (mode === 'combined') {
      return hasSearch 
        ? "No documents found matching your search across Code and Law"
        : "Enter a search query to find documents across both sources";
    } else if (mode === 'mac') {
      return hasSearch
        ? "No Administrative Code documents found matching your search"
        : "Select a Department and Bureau to view documents";
    } else if (mode === 'mcl') {
      return hasSearch
        ? "No Compiled Laws documents found matching your search"
        : "Expand a Chapter and select a Statute to view documents";
    }
    return "No documents found";
  };
  
  if (documents.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">{getEmptyMessage()}</p>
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
