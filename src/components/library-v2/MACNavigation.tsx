import { Combobox, ComboboxOption } from "@/components/ui/combobox";
import { Loader2 } from "lucide-react";
import { DropdownDepartment, DropdownBureau } from "@/lib/api";

interface MACNavigationProps {
  departments: DropdownDepartment[];
  bureaus: DropdownBureau[];
  selectedDepartment: string;
  selectedBureau: string;
  onDepartmentChange: (dept: string) => void;
  onBureauChange: (bureau: string) => void;
  isLoading?: boolean;
  documentCount?: number;
  searchSlot?: React.ReactNode;
  compact?: boolean;
}

export function MACNavigation({
  departments,
  bureaus,
  selectedDepartment,
  selectedBureau,
  onDepartmentChange,
  onBureauChange,
  isLoading = false,
  documentCount = 0,
  searchSlot,
  compact = false
}: MACNavigationProps) {
  // Transform data for Combobox
  const departmentOptions: ComboboxOption[] = departments.map(dept => ({
    value: dept.department,
    label: dept.department,
    count: dept.count
  }));

  const bureauOptions: ComboboxOption[] = bureaus.map(bureau => ({
    value: bureau.bureau,
    label: bureau.bureau,
    count: bureau.count
  }));
  
  return (
    <div className={compact ? "flex min-w-0 flex-wrap items-end gap-3" : "w-full space-y-4 rounded-lg bg-muted/50 p-6"}>
      {!compact && <h3 className="mb-3 text-lg font-semibold">Browse by Structure</h3>}
      {searchSlot && <div className="mb-4">{searchSlot}</div>}
      
      {isLoading && departments.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <p className="ml-3 text-sm text-muted-foreground">Loading departments...</p>
        </div>
      ) : (
        <>
          <div className={compact ? "flex min-w-[220px] flex-1 flex-col items-stretch gap-1" : ""}>
            <label className={compact ? "text-xs font-medium text-muted-foreground" : "mb-2 block text-sm font-medium"}>
              Department
            </label>
            <Combobox
              value={selectedDepartment}
              onValueChange={onDepartmentChange}
              options={departmentOptions}
              placeholder="Select Department"
              emptyMessage="No department found."
              className={compact ? "h-10 w-full rounded-[10px] bg-card" : undefined}
            />
          </div>
          
          <div className={compact ? "flex min-w-[180px] flex-1 flex-col items-stretch gap-1" : ""}>
            <label className={compact ? "text-xs font-medium text-muted-foreground" : "mb-2 block text-sm font-medium"}>
              Bureau
            </label>
            <Combobox
              value={selectedBureau}
              onValueChange={onBureauChange}
              options={bureauOptions}
              placeholder="Select Bureau"
              emptyMessage={selectedDepartment ? "No bureau found." : "Select a department first"}
              disabled={!selectedDepartment}
              className={compact ? "h-10 w-full rounded-[10px] bg-card" : undefined}
            />
          </div>
          
          {!compact && selectedDepartment && documentCount > 0 && (
            <div className="mt-4 p-3 bg-primary/10 rounded-lg text-sm">
              <p className="text-foreground font-medium">
                {documentCount} documents available
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
