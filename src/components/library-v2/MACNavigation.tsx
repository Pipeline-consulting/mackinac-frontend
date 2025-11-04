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
    <div className="w-full lg:w-80 xl:w-96 lg:min-w-[280px] lg:max-w-[400px] flex-shrink-0 bg-muted/50 p-6 rounded-lg space-y-4 transition-all duration-200">
      <h3 className="font-semibold text-lg mb-4">Browse by Structure</h3>
      
      <div>
        <label className="block text-sm font-medium mb-2" htmlFor="department-select">
          Department
        </label>
        <Select value={selectedDepartment} onValueChange={onDepartmentChange}>
          <SelectTrigger className="w-full bg-background text-left">
            <SelectValue placeholder="Select Department" />
          </SelectTrigger>
          <SelectContent position="popper" sideOffset={5} className="z-50 max-h-[300px] overflow-y-auto bg-background">
            {departments.map(dept => {
              const bureauCount = Object.keys(hierarchy[dept] || {}).length;
              return (
                <SelectItem key={dept} value={dept}>
                  {dept} ({bureauCount})
                </SelectItem>
              );
            })}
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
          <SelectTrigger className="w-full bg-background text-left">
            <SelectValue placeholder="Select Bureau" />
          </SelectTrigger>
          <SelectContent position="popper" sideOffset={5} className="z-50 max-h-[300px] overflow-y-auto bg-background">
            {bureaus.map(bureau => {
              const docCount = hierarchy[selectedDepartment]?.[bureau]?.length || 0;
              return (
                <SelectItem key={bureau} value={bureau}>
                  {bureau} ({docCount})
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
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
