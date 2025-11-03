import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
  
  return (
    <div className="w-full lg:w-[30%] bg-muted/50 p-6 rounded-lg space-y-4 transition-all duration-200">
      <h3 className="font-semibold text-lg mb-4">Browse by Structure</h3>
      
      <div>
        <label className="block text-sm font-medium mb-2" htmlFor="department-select">
          Department
        </label>
        <Select value={selectedDepartment} onValueChange={onDepartmentChange}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select Department" />
          </SelectTrigger>
          <SelectContent>
            {departments.map(dept => (
              <SelectItem key={dept} value={dept}>{dept}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      
      <div>
        <label className="block text-sm font-medium mb-2" htmlFor="bureau-select">
          Bureau
        </label>
        <Select 
          value={selectedBureau} 
          onValueChange={onBureauChange}
          disabled={!selectedDepartment}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select Bureau" />
          </SelectTrigger>
          <SelectContent>
            {bureaus.map(bureau => (
              <SelectItem key={bureau} value={bureau}>{bureau}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      
      {selectedDepartment && selectedBureau && (
        <div className="mt-4 p-3 bg-primary/10 rounded text-sm">
          <p className="text-foreground">
            {hierarchy[selectedDepartment]?.[selectedBureau]?.length || 0} documents
          </p>
        </div>
      )}
    </div>
  );
}
