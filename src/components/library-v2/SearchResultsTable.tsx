import { Link } from "react-router-dom";
import { Bookmark } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { highlightSearchTerm } from "@/utils/textHighlighter";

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

  if (documents.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground text-lg">{getEmptyMessage()}</p>
      </div>
    );
  }

  const getCodeForDocument = (doc: any) => {
    // For Code, use regulation_id; for Law, use section_number
    return doc.regulation_id || doc.section_number || "N/A";
  };

  return (
    <div className="w-full overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[100px]">Type</TableHead>
            <TableHead className="w-[150px]">Code</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="w-[50px]"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {documents.map((doc) => (
            <TableRow key={doc.id} className="group">
              <TableCell>
                <Badge
                  variant={doc.source === 'Law' ? 'default' : 'secondary'}
                  className={doc.source === 'Law' ? 'bg-green-500 hover:bg-green-600 text-white' : 'bg-blue-500 hover:bg-blue-600 text-white'}
                >
                  {doc.source}
                </Badge>
              </TableCell>
              <TableCell>
                <Link
                  to={`/regulation/${doc.id}?from=library-v2`}
                  className="text-primary hover:text-primary/80 underline font-medium"
                >
                  {getCodeForDocument(doc)}
                </Link>
              </TableCell>
              <TableCell>
                <Link
                  to={`/regulation/${doc.id}?from=library-v2`}
                  className="block text-sm"
                >
                  {highlightSearchTerm(doc.description, searchQuery)}
                </Link>
              </TableCell>
              <TableCell>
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
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
