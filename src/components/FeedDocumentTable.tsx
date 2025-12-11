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
import { highlightSearchTerm } from "@/utils/textHighlighter";

interface Regulation {
  id: string;
  title: string;
  description: string;
  regulationId: string;
  department: string;
  division: string;
  status: "Active" | "Under Review";
  sourceName: string;
}

interface FeedDocumentTableProps {
  documents: Regulation[];
  searchQuery: string;
  savedRegulations: string[];
  onSave: (id: string) => void;
}

export function FeedDocumentTable({
  documents,
  searchQuery,
  savedRegulations,
  onSave,
}: FeedDocumentTableProps) {
  if (documents.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-muted-foreground">
          {searchQuery
            ? `No regulations found for "${searchQuery}"`
            : "No regulations found matching your criteria."}
        </p>
      </div>
    );
  }

  const isRepealed = (status: string) => status === "Under Review";

  return (
    <div className="border border-border rounded-lg bg-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="w-[200px] font-semibold">Document</TableHead>
            <TableHead className="w-[100px] font-semibold">Type</TableHead>
            <TableHead className="font-semibold">Description</TableHead>
            <TableHead className="w-[50px]"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {documents.map((doc) => (
            <TableRow
              key={doc.id}
              className="hover:bg-muted/30 cursor-pointer group"
            >
              <TableCell className="font-medium">
                <Link
                  to={`/regulation/${doc.id}?from=feed${searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : ""}`}
                  className="text-primary hover:underline"
                >
                  {highlightSearchTerm(doc.regulationId || doc.title, searchQuery)}
                </Link>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {doc.sourceName === "Michigan Compiled Laws" ? "Statute" : "Rule"}
              </TableCell>
              <TableCell>
                <Link
                  to={`/regulation/${doc.id}?from=feed${searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : ""}`}
                  className="block"
                >
                  {isRepealed(doc.status) && (
                    <span className="text-destructive font-medium">Repealed - </span>
                  )}
                  <span className={isRepealed(doc.status) ? "text-muted-foreground" : ""}>
                    {highlightSearchTerm(doc.division || doc.description, searchQuery)}
                  </span>
                </Link>
              </TableCell>
              <TableCell>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSave(doc.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-muted rounded"
                >
                  <Bookmark
                    className={`h-4 w-4 ${
                      savedRegulations.includes(doc.id)
                        ? "fill-primary text-primary"
                        : "text-muted-foreground"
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
