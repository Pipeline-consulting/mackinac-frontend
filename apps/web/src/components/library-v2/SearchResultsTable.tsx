import { Link } from "react-router-dom";
import { Bookmark } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { highlightSearchTerm } from "@/utils/textHighlighter";
import { StandardTable, type ColumnDef } from '@/components/standard-table';

interface SearchResultsTableProps {
  documents: any[];
  searchQuery: string;
  savedRegulations: string[];
  onSave: (id: string) => void;
  mode?: 'combined' | 'mac' | 'mcl' | 'recent';
  hasSearch?: boolean;
}

export function SearchResultsTable({
  documents,
  searchQuery,
  savedRegulations,
  onSave,
  mode,
  hasSearch = false
}: SearchResultsTableProps) {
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

  const getCodeForDocument = (doc: any) => {
    return doc.regulation_id || doc.section_number || "N/A";
  };

  const columns: ColumnDef<any>[] = [
    {
      id: 'type',
      header: 'Type',
      className: 'w-[100px]',
      cell: (doc) => (
        <Badge
          variant={doc.source === 'Law' ? 'default' : 'secondary'}
          className={doc.source === 'Law' ? 'bg-green-500 hover:bg-green-600 text-white' : 'bg-blue-500 hover:bg-blue-600 text-white'}
        >
          {doc.source}
        </Badge>
      ),
    },
    {
      id: 'code',
      header: 'Code',
      className: 'w-[150px]',
      cell: (doc) => (
        <Link
          to={`/regulation/${doc.id}?from=library-v2`}
          className="text-primary hover:text-primary/80 underline font-medium"
          onClick={(e) => e.stopPropagation()}
        >
          {getCodeForDocument(doc)}
        </Link>
      ),
    },
    {
      id: 'description',
      header: 'Description',
      cell: (doc) => (
        <span className="text-sm">
          {highlightSearchTerm(doc.description, searchQuery)}
        </span>
      ),
    },
    {
      id: 'bookmark',
      header: '',
      className: 'w-[50px]',
      hideOnMobile: true,
      cell: (doc) => (
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onSave(doc.id);
          }}
          className="opacity-0 group-hover:opacity-100 transition-opacity"
        >
          <Bookmark
            className={`h-5 w-5 ${
              savedRegulations.includes(doc.id)
                ? 'fill-primary text-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          />
        </button>
      ),
    },
  ];

  return (
    <StandardTable
      data={documents}
      columns={columns}
      keyField="id"
      emptyMessage={getEmptyMessage()}
      showViewToggle={false}
    />
  );
}
