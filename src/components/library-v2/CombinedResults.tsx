import { Checkbox } from "@/components/ui/checkbox";
import { SearchResultsTable } from "./SearchResultsTable";

interface CombinedResultsProps {
  documents: any[];
  counts: { code: number; law: number };
  sourceFilter: 'both' | 'code' | 'law';
  onSourceFilterChange: (filter: 'both' | 'code' | 'law') => void;
  savedRegulations: string[];
  onSave: (id: string) => void;
  searchQuery: string;
}

export function CombinedResults({
  documents,
  counts,
  sourceFilter,
  onSourceFilterChange,
  savedRegulations,
  onSave,
  searchQuery
}: CombinedResultsProps) {
  const filteredDocs = documents.filter(d => {
    if (sourceFilter === 'both') return true;
    if (sourceFilter === 'code') return d.source === 'Code';
    if (sourceFilter === 'law') return d.source === 'Law';
    return true;
  });
  
  return (
    <div>
      {/* Result Count & Filters */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{counts.code + counts.law} results:</span>
          {' '}
          <span className="text-blue-600">{counts.code} from Code</span>,
          {' '}
          <span className="text-green-600">{counts.law} from Law</span>
        </p>
        
        {/* Source Filter Checkboxes */}
        <div className="flex gap-4">
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox 
              checked={sourceFilter !== 'law'}
              onCheckedChange={(checked) => {
                if (checked) {
                  onSourceFilterChange(sourceFilter === 'law' ? 'both' : 'code');
                } else {
                  onSourceFilterChange('law');
                }
              }}
            />
            <span>Show Code</span>
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox 
              checked={sourceFilter !== 'code'}
              onCheckedChange={(checked) => {
                if (checked) {
                  onSourceFilterChange(sourceFilter === 'code' ? 'both' : 'law');
                } else {
                  onSourceFilterChange('code');
                }
              }}
            />
            <span>Show Law</span>
          </label>
        </div>
      </div>
      
      {/* Search Results Table */}
      <SearchResultsTable
        documents={filteredDocs}
        searchQuery={searchQuery}
        savedRegulations={savedRegulations}
        onSave={onSave}
        mode="combined"
        hasSearch={true}
      />
    </div>
  );
}
