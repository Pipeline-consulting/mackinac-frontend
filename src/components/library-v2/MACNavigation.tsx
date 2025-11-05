import { Combobox, ComboboxOption } from "@/components/ui/combobox";

interface MACNavigationProps {
  hierarchy: Record<string, Record<string, any[]>>;
  selectedDepartment: string;
  selectedBureau: string;
  onDepartmentChange: (dept: string) => void;
  onBureauChange: (bureau: string) => void;
}

export function MACNavigation({
  hierarchy,
  selectedDepartment,
  selectedBureau,
  onDepartmentChange,
  onBureauChange
}: MACNavigationProps) {
  const departments = Object.keys(hierarchy).sort();
  const bureaus = selectedDepartment ? Object.keys(hierarchy[selectedDepartment] || {}).sort() : [];
  
  // Transform data for Combobox
  const departmentOptions: ComboboxOption[] = departments.map(dept => ({
    value: dept,
    label: dept,
    count: Object.keys(hierarchy[dept] || {}).length
  }));

  const bureauOptions: ComboboxOption[] = bureaus.map(bureau => ({
    value: bureau,
    label: bureau,
    count: hierarchy[selectedDepartment]?.[bureau]?.length || 0
  }));
  
  return (
    <div className="w-full lg:w-80 xl:w-96 lg:min-w-[280px] lg:max-w-[400px] flex-shrink-0 bg-muted/50 p-6 rounded-lg space-y-4 transition-all duration-200">
      <h3 className="font-semibold text-lg mb-4">Browse by Structure</h3>
      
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
          emptyMessage="No bureau found."
          disabled={!selectedDepartment}
        />
      </div>
      
      {selectedDepartment && selectedBureau && (
        <div className="mt-4 p-3 bg-primary/10 rounded-lg text-sm">
          <p className="text-foreground font-medium">
            {hierarchy[selectedDepartment]?.[selectedBureau]?.length || 0} documents available
          </p>
        </div>
      )}
    </div>
  );
}
