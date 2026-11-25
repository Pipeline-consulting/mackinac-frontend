import { useRef, useState, type ComponentPropsWithoutRef } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { downloadTable, readTableRows, type TableFileFormat } from "@/utils/tableExport";

interface DownloadableTableProps extends ComponentPropsWithoutRef<"table"> {
  /** Off while the answer is still streaming or was stopped: the table may be incomplete. */
  downloadable?: boolean;
}

/**
 * A table in an AI answer, with a menu above it that saves the table as CSV or
 * as an Excel workbook (PIP-290). The menu button has no text of its own, so
 * the answer's text is unchanged for chat search and highlights, and copy
 * leaves it out (`data-copy-ignore`).
 */
export function DownloadableTable({ downloadable = true, className, ...props }: DownloadableTableProps) {
  const tableRef = useRef<HTMLTableElement>(null);
  const [saving, setSaving] = useState(false);

  const save = (format: TableFileFormat) => {
    const table = tableRef.current;
    if (!table) return;
    const rows = readTableRows(table);
    if (rows.length === 0) {
      toast.error("This table is empty.");
      return;
    }
    setSaving(true);
    downloadTable(rows, format)
      .catch((error) => {
        console.error("Table download failed", error);
        toast.error("Unable to download the table.");
      })
      .finally(() => setSaving(false));
  };

  return (
    <div className="my-4">
      {downloadable && (
        <div data-copy-ignore className="mb-1 flex justify-end">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                disabled={saving}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                title="Download table"
                aria-label="Download table"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => save("xlsx")}>Download Excel (.xlsx)</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => save("csv")}>Download CSV (.csv)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      <div className="overflow-x-auto">
        {/* The wrapper spaces the table: `.prose table` in index.css also sets a
            margin, which would push the table away from its download button. */}
        <table ref={tableRef} className={cn("!my-0", className)} {...props} />
      </div>
    </div>
  );
}
