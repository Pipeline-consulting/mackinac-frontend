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
  searchSlot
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
    <div className="w-full bg-muted/50 p-6 rounded-lg space-y-4">
      <h3 className="font-semibold text-lg mb-3">Browse by Structure</h3>
      {searchSlot && <div className="mb-4">{searchSlot}</div>}
      
      {isLoading && departments.length === 0 ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          <p className="ml-3 text-sm text-muted-foreground">Loading departments...</p>
        </div>
      ) : (
        <>
          <div>
            <label className="block text-sm font-medium mb-2">
              Department
            </label>
            <Combobox
              value={selectedDepartment}
              onValueChange={onDepartmentChange}
              options={departmentOptions}
              placeholder="Select Department"
              emptyMessage="No department found."
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-2">
              Bureau
            </label>
            <Combobox
              value={selectedBureau}
              onValueChange={onBureauChange}
              options={bureauOptions}
              placeholder="Select Bureau"
              emptyMessage={selectedDepartment ? "No bureau found." : "Select a department first"}
              disabled={!selectedDepartment}
            />
          </div>
          
          {selectedDepartment && documentCount > 0 && (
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
